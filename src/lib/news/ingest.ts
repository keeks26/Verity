import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import Parser from "rss-parser";
import { getDb } from "@/db";
import { articles } from "@/db/schema";
import { FEEDS, type FeedSource } from "./feeds";
import type { FeedFailure } from "./types";

const FETCH_TIMEOUT_MS = 10_000;
const SUMMARY_MAX_CHARS = 500;
const USER_AGENT = "Verity/0.1 (personal news briefing; RSS reader)";

/** A manual refresh within this window reuses the previous run instead of re-fetching every feed. */
const MIN_INTERVAL_MS = 30_000;

type ArticleRow = typeof articles.$inferInsert;

export type IngestResult = {
  articlesSeen: number;
  failures: FeedFailure[];
};

type MediaFields = {
  mediaThumbnail?: { $?: { url?: string } };
  mediaContent?: { $?: { url?: string; medium?: string; type?: string } }[];
};

const parser = new Parser<Record<string, never>, MediaFields>({
  customFields: {
    item: [
      ["media:thumbnail", "mediaThumbnail"],
      ["media:content", "mediaContent", { keepArray: true }],
    ],
  },
});

function httpUrl(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** First image the item offers: media thumbnail, image media content, image enclosure, or an <img> in its HTML. */
function imageSource(item: Parser.Item & MediaFields): string | undefined {
  const isImageType = (type: string | undefined) => type === undefined || type.startsWith("image/");
  return (
    item.mediaThumbnail?.$?.url ??
    item.mediaContent?.find((media) => media.$?.medium === "image" || isImageType(media.$?.type))?.$?.url ??
    (item.enclosure && isImageType(item.enclosure.type) ? item.enclosure.url : undefined) ??
    item.content?.match(/<img[^>]+src="([^"]+)"/)?.[1]
  );
}

function canonicalUrl(link: string | undefined): URL | null {
  const url = httpUrl(link);
  if (!url) return null;
  url.hash = "";
  // Tracking parameters would make the same article look like two.
  for (const key of [...url.searchParams.keys()]) if (key.startsWith("utm_")) url.searchParams.delete(key);
  return url;
}

function publishedDate(value: string | undefined, fetchedAt: Date): Date {
  const time = value ? Date.parse(value) : Number.NaN;
  // Missing, unparseable, or future-dated items fall back to the fetch time.
  return Number.isNaN(time) || time > fetchedAt.getTime() ? fetchedAt : new Date(time);
}

async function fetchFeed(feed: FeedSource, fetchedAt: Date): Promise<ArticleRow[]> {
  const response = await fetch(feed.url, {
    headers: {
      "user-agent": USER_AGENT,
      accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, */*;q=0.8",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const parsed = await parser.parseString(await response.text());
  return parsed.items.flatMap((item) => {
    const url = canonicalUrl(item.link);
    const title = (item.title ?? "").replace(/\s+/g, " ").trim();
    if (!url || !title || (feed.include && !feed.include(item, url))) return [];
    const description = item.contentSnippet ?? item.summary ?? "";
    const summary = (feed.summarize ? feed.summarize(description) : description).replace(/\s+/g, " ").trim();
    const image = httpUrl(imageSource(item))?.href;
    const placement = feed.categorize?.(url) ?? feed;
    return [
      {
        id: createHash("sha256").update(url.href).digest("hex"),
        url: url.href,
        title,
        // Some feeds repeat the headline as the description.
        summary: summary === title ? "" : summary.slice(0, SUMMARY_MAX_CHARS),
        publisher: feed.publisher,
        category: placement.category,
        region: placement.region,
        imageUrl: image && feed.enlargeImage ? feed.enlargeImage(image) : (image ?? null),
        publishedAt: publishedDate(item.isoDate ?? item.pubDate, fetchedAt),
        fetchedAt,
      },
    ];
  });
}

async function runIngest(): Promise<IngestResult> {
  const fetchedAt = new Date();
  const results = await Promise.allSettled(FEEDS.map((feed) => fetchFeed(feed, fetchedAt)));

  // First occurrence wins, so the earliest feed in FEEDS sets the placement.
  const rows = new Map<string, ArticleRow>();
  const failures: FeedFailure[] = [];
  results.forEach((result, index) => {
    const feed = FEEDS[index];
    if (result.status === "rejected") {
      const reason = result.reason instanceof Error ? result.reason.message : String(result.reason);
      failures.push({ publisher: feed.publisher, category: feed.category, reason });
      return;
    }
    for (const row of result.value) if (!rows.has(row.id)) rows.set(row.id, row);
  });

  if (rows.size > 0) {
    await getDb()
      .insert(articles)
      .values([...rows.values()])
      .onConflictDoUpdate({
        target: articles.id,
        set: {
          title: sql`excluded.title`,
          summary: sql`excluded.summary`,
          imageUrl: sql`excluded.image_url`,
          // published_at is kept: undated items would otherwise jump to "just now" on every refresh.
          fetchedAt: sql`excluded.fetched_at`,
        },
      });
  }

  return { articlesSeen: rows.size, failures };
}

type IngestState = {
  inFlight?: Promise<IngestResult>;
  last?: { at: number; result: IngestResult };
};

const globalForIngest = globalThis as typeof globalThis & { verityIngest?: IngestState };
const state: IngestState = (globalForIngest.verityIngest ??= {});

/** Fetches every feed and upserts the articles. Concurrent callers share one run. */
export function ingestFeeds(): Promise<IngestResult> {
  if (state.inFlight) return state.inFlight;
  if (state.last && Date.now() - state.last.at < MIN_INTERVAL_MS) return Promise.resolve(state.last.result);

  state.inFlight = runIngest()
    .then((result) => {
      state.last = { at: Date.now(), result };
      return result;
    })
    .finally(() => {
      state.inFlight = undefined;
    });
  return state.inFlight;
}
