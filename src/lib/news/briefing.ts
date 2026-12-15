import { desc, getTableColumns, inArray, lte, max, sql } from "drizzle-orm";
import { after } from "next/server";
import { getDb } from "@/db";
import { articles } from "@/db/schema";
import { FEEDS } from "./feeds";
import { ingestFeeds } from "./ingest";
import { CATEGORIES, REGIONS, type Briefing, type Category, type FeedFailure, type Region } from "./types";

/**
 * Newest stories kept per source within each category and region, so a prolific
 * source (Techmeme, AlphaSignal) can't crowd out a daily digest (TLDR) on the same beat.
 */
const STORIES_PER_SOURCE = 6;
const STALE_AFTER_MS = 15 * 60_000;

function isCategory(value: string): value is Category {
  return (CATEGORIES as readonly string[]).includes(value);
}

function isRegion(value: string | null): value is Region {
  return (REGIONS as readonly (string | null)[]).includes(value);
}

export async function getBriefing(failures: FeedFailure[] = []): Promise<Briefing> {
  const db = getDb();
  const ranked = db.$with("ranked").as(
    db
      .select({
        ...getTableColumns(articles),
        rank: sql<number>`row_number() over (partition by ${articles.category}, ${articles.region}, ${articles.publisher} order by ${articles.publishedAt} desc)`.as(
          "rank",
        ),
      })
      .from(articles)
      // Stories from feeds that were removed from FEEDS drop out of the briefing.
      .where(inArray(articles.publisher, [...new Set(FEEDS.map((feed) => feed.publisher))])),
  );

  const [rows, [latest]] = await Promise.all([
    db.with(ranked).select().from(ranked).where(lte(ranked.rank, STORIES_PER_SOURCE)).orderBy(desc(ranked.publishedAt)),
    db.select({ fetchedAt: max(articles.fetchedAt) }).from(articles),
  ]);

  return {
    stories: rows.flatMap(({ category, region, ...row }) => {
      if (!isCategory(category)) return [];
      // World & Politics stories always carry a region; other categories never do.
      if (category === "politics" ? !isRegion(region) : region !== null) return [];
      return [
        {
          id: row.id,
          url: row.url,
          title: row.title,
          summary: row.summary,
          publisher: row.publisher,
          category,
          region: region as Region | null,
          imageUrl: row.imageUrl,
          publishedAt: row.publishedAt.toISOString(),
        },
      ];
    }),
    lastFetchedAt: latest?.fetchedAt?.toISOString() ?? null,
    failures,
  };
}

/**
 * Briefing for a page view. An empty database is filled before responding;
 * stale news is served immediately and refreshed in the background.
 */
export async function loadBriefing(): Promise<Briefing> {
  const briefing = await getBriefing();
  if (briefing.lastFetchedAt === null) {
    const { failures } = await ingestFeeds();
    return getBriefing(failures);
  }
  if (Date.now() - Date.parse(briefing.lastFetchedAt) > STALE_AFTER_MS) {
    after(() => ingestFeeds());
  }
  return briefing;
}

/** Briefing after an explicit refresh. */
export async function refreshBriefing(): Promise<Briefing> {
  const { failures } = await ingestFeeds();
  return getBriefing(failures);
}
