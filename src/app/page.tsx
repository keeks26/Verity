import { connection } from "next/server";
import { Suspense } from "react";
import { Briefing } from "@/components/briefing";
import { BriefingSkeleton } from "@/components/briefing-skeleton";
import { loadBriefing } from "@/lib/news/briefing";

export default function Home() {
  return (
    <Suspense fallback={<BriefingSkeleton />}>
      <TodaysBriefing />
    </Suspense>
  );
}

async function TodaysBriefing() {
  await connection();
  return <Briefing initial={await loadBriefing()} />;
}
