import { CATEGORY_LABELS, REGION_LABELS, type Story } from "./types";

/** What a listener can ask a debrief to cover: each World & Politics region, plus the other categories. */
export const TOPICS = ["global", "us", "india", "germany", "karnataka", "technology", "ai", "culture"] as const;

export type Topic = (typeof TOPICS)[number];

export const TOPIC_LABELS: Record<Topic, string> = {
  global: REGION_LABELS.global,
  us: REGION_LABELS.us,
  india: REGION_LABELS.india,
  germany: REGION_LABELS.germany,
  karnataka: REGION_LABELS.karnataka,
  technology: CATEGORY_LABELS.technology,
  ai: CATEGORY_LABELS.ai,
  culture: CATEGORY_LABELS.culture,
};

export function isTopic(value: unknown): value is Topic {
  return (TOPICS as readonly unknown[]).includes(value);
}

export function topicOf(story: Story): Topic {
  return story.category === "politics" ? (story.region ?? "global") : story.category;
}
