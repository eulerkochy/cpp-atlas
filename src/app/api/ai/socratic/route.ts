import { NextResponse } from "next/server";
import { resolveAiSources } from "@/lib/ai-sources";
import {
  createGeminiClient,
  formatGeminiError,
  GEMINI_CHAT_MODEL,
  resolveGeminiApiKey,
} from "@/lib/gemini";
import {
  appendMessages,
  applyVerdict,
  createSession,
  INTEGRATIVE,
  markExplained,
  MAX_ANSWER_CHARS,
  nudgeDifficulty,
  planNext,
  reconcileSession,
  recordQuestion,
  sanitizeSession,
  type LevelChange,
  type MessageVerdict,
  type NextQuestion,
  type SocraticSession,
  type Verdict,
} from "@/lib/socratic";
import {
  buildGraderInput,
  buildGraderSystem,
  buildTurnInput,
  buildTutorSystem,
  explainsNow,
  GRADE_SCHEMA,
  TURN_SCHEMA,
  type SocraticAction,
  type TurnEvent,
} from "@/lib/socratic-prompt";
import { getSocraticSkills, getTopic } from "@/lib/topics";

const ACTIONS: readonly SocraticAction[] = [
  "start",
  "answer",
  "tell",
  "skip",
  "easier",
  "harder",
];

/** Commands a reader may type instead of pressing the button. */
const TYPED_COMMANDS: Record<string, SocraticAction> = {
  "just tell me": "tell",
  "tell me": "tell",
  easier: "easier",
  harder: "harder",
};

const DIAGNOSTIC_SKIPS = new Set([
  "i don't know",
  "i dont know",
  "don't know",
  "dont know",
  "idk",
  "skip",
  "pass",
]);

/** What the transcript shows when a button was pressed instead of typing. */
const BUTTON_TEXT: Partial<Record<SocraticAction, string>> = {
  tell: "Just tell me.",
  skip: "I don't know.",
  easier: "Easier, please.",
  harder: "Harder, please.",
};

class UnreadableReply extends Error {}

const bad = (error: string, status = 400) =>
  NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const keyInfo = resolveGeminiApiKey(request);
  if (!keyInfo) {
    return NextResponse.json(
      {
        code: "MISSING_API_KEY",
        error: "Gemini API key is not configured on this server.",
      },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return bad("Invalid JSON request body.");
  }
  if (!body || typeof body !== "object") return bad("Invalid JSON request body.");

  const topic = typeof body.slug === "string" ? getTopic(body.slug) : null;
  const skills = topic ? getSocraticSkills(topic) : [];
  if (!topic || skills.length === 0) {
    return bad("The tutor is not available for this topic.", 404);
  }

  let action = ACTIONS.find((a) => a === body.action);
  if (!action) return bad("Unknown action.");

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (action === "answer") {
    if (!message || message.length > MAX_ANSWER_CHARS) {
      return bad(
        `Answer must be between 1 and ${MAX_ANSWER_CHARS.toLocaleString("en-US")} characters.`
      );
    }
    action =
      TYPED_COMMANDS[message.toLowerCase().replace(/[.!]+$/, "")] ?? action;
  }

  let session: SocraticSession;
  if (action === "start") {
    session = createSession(skills);
  } else {
    const saved = sanitizeSession(body.session);
    if (!saved) return bad("The saved session could not be read. Start again.");
    session = reconcileSession(saved, skills);
    if (session.phase === "done") return bad("This session is finished.");
    if (
      action === "answer" &&
      session.pending?.purpose === "diagnostic" &&
      DIAGNOSTIC_SKIPS.has(message.toLowerCase().replace(/[.!?]+$/, "").trim())
    ) {
      action = "skip";
    }
  }

  const finalAction: SocraticAction = action;
  const initialSession: SocraticSession = session;
  const wantsStream =
    request.headers.get("accept")?.includes("text/event-stream") ?? false;

  // The article without quiz answers, so the tutor cannot leak them.
  const article =
    resolveAiSources([{ kind: "topic", slug: topic.slug }], {
      includeQuizAnswers: false,
    }).documents[0]?.markdown ?? "";

  const ai = createGeminiClient(keyInfo.apiKey);
  const askModel = async (
    system: string,
    input: string,
    schema: Record<string, unknown>
  ): Promise<Record<string, unknown>> => {
    const res = await ai.interactions.create(
      {
        model: GEMINI_CHAT_MODEL,
        system_instruction: system,
        input,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema,
        },
        store: false,
      },
      { signal: request.signal }
    );
    try {
      const rawJson = (res.output_text ?? "")
        .trim()
        .replace(/^```(?:json)?\s*\n?/i, "")
        .replace(/\n?```\s*$/, "")
        .trim();
      const parsed: unknown = JSON.parse(rawJson);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Reported below
    }
    throw new UnreadableReply();
  };
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

  type TurnEmitter = (
    event: "stage" | "graded",
    payload: Record<string, unknown>
  ) => void;

  const runTurn = async (
    emit?: TurnEmitter
  ): Promise<{
    session: SocraticSession;
    change: LevelChange | null;
    verdict: MessageVerdict | null;
  }> => {
    let currentSession = initialSession;
    let event: TurnEvent = { kind: "start" };
    let change: LevelChange | null = null;
    let explain = false;
    let clarifying: NextQuestion | null = null;
    let messageVerdict: MessageVerdict | undefined;
    const asked = currentSession.pending;

    if (finalAction === "easier" || finalAction === "harder") {
      event = { kind: finalAction };
      currentSession = nudgeDifficulty(
        currentSession,
        finalAction === "easier" ? -1 : 1
      );
    } else if (asked && finalAction !== "start") {
      let verdict: Verdict | "clarification" | "tell_me" | "skip" =
        finalAction === "skip" ? "skip" : "tell_me";
      let missing = "";
      if (finalAction === "answer") {
        const skillLabel = currentSession.skills.find(
          (s) => s.id === asked.skillId
        )?.label;
        emit?.("stage", {
          stage: "grading",
          action: finalAction,
          ...(currentSession.phase === "teaching" && skillLabel
            ? { skillLabel }
            : {}),
        });
        // Graded in its own call: the grader never sees the conversation, so a
        // friendly exchange cannot talk it into a pass.
        const grade = await askModel(
          buildGraderSystem(article),
          buildGraderInput(asked, message),
          GRADE_SCHEMA
        );
        const raw = text(grade.verdict);
        if (
          raw !== "correct" &&
          raw !== "partial" &&
          raw !== "incorrect" &&
          raw !== "clarification" &&
          raw !== "tell_me"
        ) {
          throw new UnreadableReply();
        }
        verdict = raw;
        missing = text(grade.missing).slice(0, 600);
      }

      if (verdict === "clarification") {
        event = { kind: "clarify", asked };
        clarifying = asked;
        messageVerdict = "clarify";
      } else {
        event =
          verdict === "skip"
            ? { kind: "skip", asked }
            : verdict === "tell_me"
              ? { kind: "tell", asked }
              : { kind: "graded", asked, verdict, missing };
        const missesBefore =
          asked.skillId === INTEGRATIVE
            ? currentSession.integrativeMisses
            : (currentSession.skills.find((s) => s.id === asked.skillId)
                ?.misses ?? 0);
        explain = explainsNow(event, missesBefore);
        const appliedVerdict: Verdict =
          verdict === "tell_me" || verdict === "skip" ? "incorrect" : verdict;
        ({ session: currentSession, change } = applyVerdict(
          currentSession,
          appliedVerdict
        ));
        if (explain) currentSession = markExplained(currentSession, asked.skillId);

        if (asked.purpose === "diagnostic") {
          messageVerdict = "diagnostic";
        } else if (explain) {
          messageVerdict = "explained";
        } else {
          messageVerdict = appliedVerdict;
        }
      }
    }

    let next: NextQuestion | null = clarifying;
    if (!next) {
      ({ session: currentSession, next } = planNext(currentSession, {
        skipReview: finalAction === "easier" || finalAction === "harder",
      }));
    }

    if (
      asked &&
      (finalAction === "answer" ||
        finalAction === "skip" ||
        finalAction === "tell")
    ) {
      emit?.("graded", {
        verdict: messageVerdict ?? null,
        change,
        explain,
        finished: !next,
      });
    }
    emit?.("stage", {
      stage: "crafting",
      action: finalAction,
      explain,
      finished: !next,
    });

    const turn = await askModel(
      buildTutorSystem(topic.title, article),
      buildTurnInput({ session: currentSession, event, next, explain, message }),
      TURN_SCHEMA
    );
    const feedback = text(turn.feedback);
    const question = text(turn.question);
    if (next ? !question : !feedback) throw new UnreadableReply();

    if (turn.revealed === true && asked && !explain && event.kind !== "start") {
      // It gave the answer away uninvited: the next answer on that skill cannot count
      // as independent.
      currentSession = markExplained(currentSession, asked.skillId);
      if (next && next.skillId === asked.skillId) {
        next = { ...next, independent: false };
      }
    }

    const said = message || BUTTON_TEXT[finalAction];
    if (said) {
      currentSession = appendMessages(currentSession, {
        role: "user",
        text: said,
      });
    }
    currentSession = appendMessages(currentSession, {
      role: "tutor",
      text: feedback,
      ...(next ? { question } : {}),
      ...(messageVerdict ? { verdict: messageVerdict } : {}),
      ...(change ? { levelChange: change } : {}),
    });
    if (next) {
      currentSession = recordQuestion(
        currentSession,
        next,
        question,
        text(turn.rubric)
      );
    }

    return {
      session: currentSession,
      change,
      verdict: messageVerdict ?? null,
    };
  };

  if (wantsStream) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        const send = (event: string, data: unknown) => {
          if (closed || request.signal.aborted) return;
          try {
            controller.enqueue(
              encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
            );
          } catch {
            closed = true;
          }
        };

        try {
          const result = await runTurn((ev, payload) => send(ev, payload));
          send("done", result);
        } catch (err) {
          if (!request.signal.aborted) {
            if (err instanceof UnreadableReply) {
              send("error", {
                status: 502,
                error:
                  "Gemini sent a reply the tutor could not read. Nothing was recorded; try again.",
              });
            } else {
              const { status, message: error } = formatGeminiError(err);
              send("error", { error, status });
            }
          }
        } finally {
          closed = true;
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  }

  try {
    const result = await runTurn();
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof UnreadableReply) {
      return bad(
        "Gemini sent a reply the tutor could not read. Nothing was recorded; try again.",
        502
      );
    }
    const { status, message: error } = formatGeminiError(err);
    return bad(error, status);
  }
}
