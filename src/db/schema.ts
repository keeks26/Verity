import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const articles = pgTable(
  "articles",
  {
    /** sha256 of the canonical article URL */
    id: text("id").primaryKey(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    publisher: text("publisher").notNull(),
    category: text("category").notNull(),
    region: text("region"),
    imageUrl: text("image_url"),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("articles_placement_published_at_idx").on(table.category, table.region, table.publisher, table.publishedAt.desc()),
  ],
);
