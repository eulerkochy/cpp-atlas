import { NextResponse } from "next/server";
import { getSocraticSkills, getTracks, topicsForCppPath } from "@/lib/topics";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const cppPath = searchParams.get("cppPath")?.trim() ?? "";

  const tracks = getTracks();
  const topics = [];

  for (const track of tracks) {
    for (const topic of track.topics) {
      const skills = getSocraticSkills(topic);
      if (skills.length === 0) continue;
      topics.push({
        slug: topic.slug,
        title: topic.title,
        trackTitle: track.title,
        skills,
      });
    }
  }

  const relatedSlugs = cppPath
    ? topicsForCppPath(cppPath)
        .filter((t) => getSocraticSkills(t).length > 0)
        .map((t) => t.slug)
    : [];

  return NextResponse.json(
    { topics, relatedSlugs },
    {
      headers: {
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      },
    }
  );
}
