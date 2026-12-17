import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { SocratesAvatar } from "@/components/SocratesAvatar";
import {
  TutorHubClient,
  type TutorTopicEntry,
} from "@/components/TutorHubClient";
import { JANE_STREET_SKILL_URL } from "@/components/SocraticTutor";
import { buildOgImageUrl, SITE } from "@/lib/site";
import { getSocraticSkills, getTracks } from "@/lib/topics";

export function generateMetadata(): Metadata {
  const title = "Socratic Tutor";
  const description =
    "Test your C++ understanding through live Socratic questioning: Socrates maps your skills across a topic and quizzes you one question at a time until you can explain every rule on your own.";
  const ogImage = buildOgImageUrl({
    title: "Socratic Tutor",
    kicker: "C++ Atlas",
    meta: "115 topics / Skill diagnostic / Independent mastery",
  });
  return {
    title,
    description,
    alternates: { canonical: "/tutor" },
    openGraph: {
      title,
      description,
      url: "/tutor",
      siteName: SITE.name,
      images: [
        { url: ogImage, width: 1200, height: 630, alt: `${title} — ${SITE.name}` },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export default function TutorHubPage() {
  const tracks = getTracks();
  const topics: TutorTopicEntry[] = [];

  for (const track of tracks) {
    for (const topic of track.topics) {
      const skills = getSocraticSkills(topic);
      if (skills.length === 0) continue;
      topics.push({
        slug: topic.slug,
        title: topic.title,
        summary: topic.summary,
        trackTitle: track.title,
        skills,
      });
    }
  }

  return (
    <>
      <PageHeader
        title="Socratic Tutor"
        icon={<SocratesAvatar size="lg" decorative />}
      >
        <p>
          Learn by reasoning instead of reading answers. Socrates runs a short
          diagnostic across a topic&rsquo;s skills, then asks narrower questions
          one at a time until you can explain every rule independently.
        </p>
        <p className="mt-2.5 text-xs text-ink-soft">
          Teaching method adapted from{" "}
          <a
            href={JANE_STREET_SKILL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-ink underline decoration-line-strong underline-offset-3 hover:decoration-ink"
          >
            Jane Street&rsquo;s socratic-tutor skill
          </a>{" "}
          (MIT).
        </p>
      </PageHeader>
      <TutorHubClient topics={topics} />
    </>
  );
}
