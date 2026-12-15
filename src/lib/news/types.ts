export const CATEGORIES = ["politics", "technology", "ai", "culture"] as const;

export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  politics: "World & Politics",
  technology: "Technology",
  ai: "AI",
  culture: "Culture",
};

/** Where a World & Politics story is about. Other categories have no region. */
export const REGIONS = ["global", "us", "india", "germany", "karnataka"] as const;

export type Region = (typeof REGIONS)[number];

export const REGION_LABELS: Record<Region, string> = {
  global: "Global",
  us: "United States",
  india: "India",
  germany: "Germany",
  karnataka: "Karnataka",
};

export type Story = {
  id: string;
  url: string;
  title: string;
  summary: string;
  publisher: string;
  category: Category;
  region: Region | null;
  imageUrl: string | null;
  /** ISO 8601 */
  publishedAt: string;
};

export type FeedFailure = {
  publisher: string;
  category: Category;
  reason: string;
};

export type Briefing = {
  stories: Story[];
  /** ISO 8601 time of the most recent successful ingest, or null before the first one. */
  lastFetchedAt: string | null;
  failures: FeedFailure[];
};
