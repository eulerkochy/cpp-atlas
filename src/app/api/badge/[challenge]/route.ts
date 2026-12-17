import { getBuildChallenge } from "@/lib/build-challenges";

const SHORT_LABELS: Record<string, string> = {
  vector: "std::vector",
  chess: "UCI Chess Engine",
  allocators: "Allocators & std::pmr",
  coroutines: "Coroutines",
  execution: "C++26 Senders & Receivers",
};

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function estimateTextWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    if ("iljtf.,:|!1 ".includes(ch)) {
      width += 4.2;
    } else if ("mwWM@%&+".includes(ch)) {
      width += 8.6;
    } else if (ch >= "A" && ch <= "Z") {
      width += 7.4;
    } else if (ch >= "0" && ch <= "9") {
      width += 6.6;
    } else {
      width += 6.3;
    }
  }
  return Math.ceil(width);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ challenge: string }> }
) {
  const { challenge: slug } = await context.params;
  const challenge = getBuildChallenge(slug);
  if (!challenge) {
    return new Response("Not found", { status: 404 });
  }

  const total = challenge.stages.length;
  const rawStages = new URL(request.url).searchParams.get("stages");
  let completed: number | null = null;
  if (rawStages !== null && rawStages.trim() !== "") {
    const parsed = Number.parseInt(rawStages, 10);
    if (Number.isFinite(parsed)) {
      completed = Math.max(0, Math.min(total, parsed));
    }
  }

  const shortLabel =
    SHORT_LABELS[challenge.slug] ??
    challenge.title.replace(/^Build your own\s+/i, "");

  const isComplete = completed !== null && completed >= total;
  const isPartial = completed !== null && completed > 0 && completed < total;

  const leftText = "C++ Atlas";
  let rightText: string;
  let rightBg: string;
  let rightFg: string;

  if (isComplete) {
    rightText = `${shortLabel} ${total}/${total} ASan+UBSan`;
    rightBg = "#123526";
    rightFg = "#6fd6a4";
  } else if (isPartial) {
    rightText = `${shortLabel} ${completed}/${total} stages`;
    rightBg = "#1b2844";
    rightFg = "#f4f7fd";
  } else {
    rightText = `${shortLabel} ${total} stages ${challenge.standard}`;
    rightBg = "#1b2844";
    rightFg = "#f4f7fd";
  }

  const leftWidth = estimateTextWidth(leftText) + 28;
  const rightWidth = estimateTextWidth(rightText) + 20;
  const totalWidth = leftWidth + rightWidth;
  const height = 22;

  const escapedLeft = escapeXml(leftText);
  const escapedRight = escapeXml(rightText);
  const ariaLabel = escapeXml(`${leftText}: ${rightText}`);
  const leftTextX = 20 + (leftWidth - 20) / 2;
  const rightTextX = leftWidth + rightWidth / 2;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="${height}" viewBox="0 0 ${totalWidth} ${height}" role="img" aria-label="${ariaLabel}">
  <title>${ariaLabel}</title>
  <clipPath id="badge-clip">
    <rect width="${totalWidth}" height="${height}" rx="4" />
  </clipPath>
  <g clip-path="url(#badge-clip)">
    <rect width="${leftWidth}" height="${height}" fill="#0c1220" />
    <rect x="${leftWidth}" width="${rightWidth}" height="${height}" fill="${rightBg}" />
  </g>
  <circle cx="11" cy="11" r="3" fill="#ffc93a" />
  <g fill="#f4f7fd" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11" font-weight="600">
    <text x="${leftTextX}" y="14.5">${escapedLeft}</text>
  </g>
  <g fill="${rightFg}" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11" font-weight="500">
    <text x="${rightTextX}" y="14.5">${escapedRight}</text>
  </g>
</svg>`;

  return new Response(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
