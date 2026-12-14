import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { RailChallengeInfo } from "@/components/build/CourseRailShell";
import { SetupWorkspace } from "@/components/build/SetupWorkspace";
import { TopicMarkdown } from "@/components/TopicMarkdown";
import { getBuildChallenge, getLiveChallengeSlugs } from "@/lib/build-challenges";
import { buildOgImageUrl, SITE } from "@/lib/site";

type Params = Promise<{ challenge: string }>;

export async function generateStaticParams() {
  return getLiveChallengeSlugs().map((challenge) => ({ challenge }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { challenge: slug } = await params;
  const challenge = getBuildChallenge(slug);
  if (!challenge) return { title: "Challenge not found" };
  const title = `Setup: ${challenge.title}`;
  const description = `Get the ${challenge.title} template repository, ./cppatlas submit and graded pushes working before stage 1.`;
  const path = `/build/${challenge.slug}/setup`;
  const ogImage = buildOgImageUrl({ title: "Nail the setup", kicker: challenge.title, meta: "Before stage 1" });
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      type: "article",
      url: path,
      siteName: SITE.name,
      images: [{ url: ogImage, width: 1200, height: 630, alt: `${title} — ${SITE.name}` }],
    },
    twitter: { card: "summary_large_image", title, description, images: [ogImage] },
  };
}

export default async function SetupPage({ params }: { params: Params }) {
  const { challenge: slug } = await params;
  const challenge = getBuildChallenge(slug);
  if (!challenge) notFound();

  const railChallenge: RailChallengeInfo = {
    slug: challenge.slug,
    title: challenge.title,
    standard: challenge.standard,
    repoUrl: challenge.repoUrl,
    stages: challenge.stages.map((s) => ({ number: s.number, slug: s.slug, title: s.title })),
  };

  return (
    <SetupWorkspace challenge={railChallenge}>
      <TopicMarkdown content={challenge.setup} />
    </SetupWorkspace>
  );
}
