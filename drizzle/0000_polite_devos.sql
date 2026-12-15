CREATE TABLE "articles" (
	"id" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"publisher" text NOT NULL,
	"category" text NOT NULL,
	"region" text,
	"image_url" text,
	"published_at" timestamp with time zone NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "articles_placement_published_at_idx" ON "articles" USING btree ("category","region","publisher","published_at" DESC NULLS LAST);