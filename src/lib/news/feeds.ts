import type Parser from "rss-parser";
import type { Category, Region } from "./types";

export type Placement = { category: Category; region: Region | null };

export type FeedSource = Placement & {
  publisher: string;
  url: string;
  /** Keeps only the feed's curated items, e.g. a daily roundup among regular articles. */
  include?: (item: Parser.Item, url: URL) => boolean;
  /** Places each item for feeds that span several beats. */
  categorize?: (url: URL) => Placement;
  /** Trims a feed's description to the part worth showing. */
  summarize?: (text: string) => string;
  /** Rewrites a feed's thumbnail URL to a larger rendition. */
  enlargeImage?: (src: string) => string;
};

/** AllSides story URLs start with a topic slug: /story/<topic>-<headline>. */
const ALLSIDES_WORLD_TOPICS = [
  "world",
  "middle-east",
  "foreign-policy",
  "trade",
  "europe",
  "asia",
  "africa",
  "latin-america",
  "china",
  "russia",
  "ukraine",
  "israel",
  "iran",
  "north-korea",
];

const bbcLargeImage = (src: string) => src.replace("/ace/standard/240/", "/ace/standard/976/");
const theHinduLargeImage = (src: string) => src.replace(/\/alternates\/LANDSCAPE_\d+$/, "/alternates/LANDSCAPE_1200");

/**
 * Curated or editor-selected sources, chosen for factual reliability and balance.
 * When the same article appears in several feeds, the first feed listed here
 * decides its placement, so narrower feeds (DW Germany) come before broader ones (DW World).
 */
export const FEEDS: readonly FeedSource[] = [
  // ── World & Politics: Global ──
  {
    // Each story summarized with coverage from left, center, and right outlets side by side.
    publisher: "AllSides",
    category: "politics",
    region: "us",
    url: "https://www.allsides.com/rss/headline-roundups",
    // The description runs on into "RELATED:" links and the full side-by-side breakdown.
    summarize: (text) => text.split("RELATED:")[0],
    categorize: (url) => {
      const topic = url.pathname.replace(/^\/story\//, "");
      if (topic.startsWith("technology-")) return { category: "technology", region: null };
      const global = ALLSIDES_WORLD_TOPICS.some((prefix) => topic.startsWith(`${prefix}-`));
      return { category: "politics", region: global ? "global" : "us" };
    },
  },
  // BBC World desk (AllSides: Center).
  {
    publisher: "BBC News",
    category: "politics",
    region: "global",
    url: "https://feeds.bbci.co.uk/news/world/rss.xml",
    enlargeImage: bbcLargeImage,
  },
  // Germany's public international broadcaster; listed before DW World so German stories land in Germany.
  { publisher: "DW", category: "politics", region: "germany", url: "https://rss.dw.com/xml/rss-en-ger" },
  { publisher: "DW", category: "politics", region: "global", url: "https://rss.dw.com/xml/rss-en-world" },

  // ── World & Politics: United States ──
  {
    // Nonpartisan daily politics newsletter that sets out what the left and right are saying.
    // Podcast clips (untagged) and reader essays (/otherposts/) are opinion, not the newsletter.
    publisher: "Tangle",
    category: "politics",
    region: "us",
    url: "https://www.readtangle.com/feed",
    include: (item, url) =>
      (item.categories?.length ?? 0) > 0 &&
      !url.pathname.startsWith("/otherposts/") &&
      !item.categories?.includes("A Grain of Saul"),
  },

  // ── World & Politics: Karnataka (before the national feeds that also carry state stories) ──
  {
    publisher: "The Hindu",
    category: "politics",
    region: "karnataka",
    url: "https://www.thehindu.com/news/national/karnataka/feeder/default.rss",
    enlargeImage: theHinduLargeImage,
  },
  {
    publisher: "The Indian Express",
    category: "politics",
    region: "karnataka",
    url: "https://indianexpress.com/section/cities/bangalore/feed/",
  },

  // ── World & Politics: India ──
  {
    publisher: "The Hindu",
    category: "politics",
    region: "india",
    url: "https://www.thehindu.com/news/national/feeder/default.rss",
    enlargeImage: theHinduLargeImage,
  },
  { publisher: "The Indian Express", category: "politics", region: "india", url: "https://indianexpress.com/section/india/feed/" },

  // ── Technology ──
  // Editor-curated tech headlines, each attributed to the outlet that reported it.
  {
    publisher: "Techmeme",
    category: "technology",
    region: null,
    url: "https://www.techmeme.com/feed.xml",
    // Descriptions read "Author / Outlet: <headline> — <excerpt>"; the headline is already the title.
    summarize: (text) => text.split(/\s—\s/).slice(1).join(" — "),
  },
  // One item per daily issue; the link opens the full digest.
  { publisher: "TLDR", category: "technology", region: null, url: "https://tldr.tech/api/rss/tech" },

  // ── AI ──
  { publisher: "TLDR", category: "ai", region: null, url: "https://tldr.tech/api/rss/ai" },
  {
    // The feed also carries model cards, papers, and repos; keep the news briefs.
    publisher: "AlphaSignal",
    category: "ai",
    region: null,
    url: "https://alphasignal.ai/rss",
    include: (_item, url) => url.pathname.startsWith("/news/"),
    // Every description ends with a newsletter sign-up line.
    summarize: (text) => text.split("Get AlphaSignal")[0],
  },

  // ── Culture ──
  {
    // ARTnews' daily "Morning Links" roundup of art-world reporting.
    publisher: "ARTnews",
    category: "culture",
    region: null,
    url: "https://www.artnews.com/feed/",
    include: (_item, url) => url.pathname.includes("morning-links"),
  },
  {
    // Artnet's daily bulletin of art-world news.
    publisher: "Artnet News",
    category: "culture",
    region: null,
    url: "https://news.artnet.com/feed",
    include: (_item, url) => url.pathname.startsWith("/artnet-bulletin/"),
  },
  // Essays, reviews, and ideas picked daily by The Chronicle of Higher Education's editors.
  { publisher: "Arts & Letters Daily", category: "culture", region: null, url: "https://www.aldaily.com/feed/" },
];
