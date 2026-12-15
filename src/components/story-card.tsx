"use client";

import { useState } from "react";
import { CATEGORY_LABELS, REGION_LABELS, type Story } from "@/lib/news/types";
import { relativeTime } from "@/lib/use-now";

type StoryCardProps = {
  story: Story;
  saved: boolean;
  now: number | null;
  onToggleSave: () => void;
  /** The day's top story: wide image, headline and summary side by side. */
  lead?: boolean;
  /** Show the category (used where stories from several categories mix, e.g. Saved). */
  showCategory?: boolean;
};

export function StoryCard({ story, saved, now, onToggleSave, lead = false, showCategory = false }: StoryCardProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const image = story.imageUrl && !imageFailed ? story.imageUrl : null;
  const place = [showCategory && CATEGORY_LABELS[story.category], story.region && REGION_LABELS[story.region]].filter(Boolean);

  return (
    <article className="group relative flex flex-col">
      {image && (
        <div
          className={`relative overflow-hidden rounded-2xl bg-black/5 ${lead ? "mb-10 aspect-[16/9] lg:aspect-[21/9]" : "mb-6 aspect-[4/3]"}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- publisher thumbnails come from arbitrary hosts */}
          <img
            src={image}
            alt=""
            loading={lead ? "eager" : "lazy"}
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-[1.03]"
          />
        </div>
      )}

      <div className={`flex-1 ${lead ? "grid gap-x-12 gap-y-6 md:grid-cols-2" : "flex flex-col"}`}>
        <div>
          <p className="text-[13px] tracking-[-0.01em] text-black/60">
            {[...place, story.publisher].join(" · ")}
            {now !== null && ` · ${relativeTime(story.publishedAt, now)}`}
          </p>
          <h3
            className={`mt-3 font-serif font-light tracking-[-0.04em] text-balance ${
              lead ? "text-[clamp(2.25rem,4vw,3.5rem)] leading-[0.98]" : "text-[clamp(1.6rem,2.2vw,1.95rem)] leading-[1.06]"
            }`}
          >
            <a
              href={story.url}
              target="_blank"
              rel="noopener noreferrer"
              className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:underline"
            >
              {story.title}
            </a>
          </h3>
        </div>

        <div className={`flex flex-1 flex-col ${lead ? "md:pt-7" : ""}`}>
          {story.summary && (
            <p
              className={`leading-[1.3] tracking-[-0.018em] ${lead ? "text-[19px] line-clamp-5" : "mt-4 text-[17px] line-clamp-4"}`}
            >
              {story.summary}
            </p>
          )}
          <div className="mt-auto flex items-center justify-between gap-4 pt-5">
            <span className="text-[14px] underline decoration-1 underline-offset-4 transition group-hover:decoration-2">
              Read at {story.publisher}
            </span>
            <button
              type="button"
              onClick={onToggleSave}
              aria-pressed={saved}
              aria-label={saved ? `Remove "${story.title}" from saved` : `Save "${story.title}"`}
              className="relative z-10 -m-2 rounded-full p-2 transition hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-black"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" aria-hidden>
                <path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4-6.5 4v-16a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
