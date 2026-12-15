import { refreshBriefing } from "@/lib/news/briefing";

export async function POST() {
  return Response.json(await refreshBriefing());
}
