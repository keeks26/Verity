"use client";

import { useState } from "react";
import { CATEGORY_LABELS, REGION_LABELS, REGIONS, type Category, type Region, type Story } from "@/lib/news/types";
import { StoryCard } from "./story-card";

const INITIAL_COUNT = 6;

type CategorySectionProps = {
  category: Category;
  stories: Story[];
  tinted: boolean;
  savedIds: ReadonlySet<string>;
  now: number | null;
  onToggleSave: (story: Story) => void;
};

/** Takes one story from each group in turn, keeping each group's order. */
function interleave(groups: Story[][]): Story[] {
  const result: Story[] = [];
  for (let i = 0; groups.some((group) => i < group.length); i++) {
    for (const group of groups) if (group[i]) result.push(group[i]);
  }
  return result;
}

/** Alternates publishers so the first row isn't all from the busiest feed. */
function mixPublishers(stories: Story[]): Story[] {
  const groups = new Map<string, Story[]>();
  for (const story of stories) {
    const group = groups.get(story.publisher);
    if (group) group.push(story);
    else groups.set(story.publisher, [story]);
  }
  return interleave([...groups.values()]);
}

function publisherList(stories: Story[]): string {
  const names = [...new Set(stories.map((story) => story.publisher))].sort();
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function CategorySection({ category, stories, tinted, savedIds, now, onToggleSave }: CategorySectionProps) {
  const [region, setRegion] = useState<Region | "all">("all");
  const [expanded, setExpanded] = useState(false);

  const regions = REGIONS.filter((option) => stories.some((story) => story.region === option));
  const inRegion = (option: Region) => mixPublishers(stories.filter((story) => story.region === option));
  let filtered: Story[];
  if (region !== "all") filtered = inRegion(region);
  else if (regions.length > 0) filtered = interleave(regions.map(inRegion));
  else filtered = mixPublishers(stories);
  const visible = expanded ? filtered : filtered.slice(0, INITIAL_COUNT);

  return (
    <section id={category} className={`scroll-mt-20 ${tinted ? "bg-mist" : ""}`}>
      <div className="mx-auto max-w-[1440px] px-6 pb-24 pt-14 sm:px-11">
        <div className="grid gap-6 border-t border-black/70 pt-8 md:grid-cols-2">
          <h2 className="font-serif text-[clamp(2.75rem,5vw,4.45rem)] font-light leading-[0.96] tracking-[-0.04em]">
            {CATEGORY_LABELS[category]}
          </h2>
          {stories.length > 0 && (
            <p className="max-w-xl text-[17px] leading-[1.3] tracking-[-0.018em] md:justify-self-end">
              From {publisherList(stories)}.
            </p>
          )}
        </div>

        {regions.length > 1 && (
          <div className="mt-10 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by region">
            {(["all", ...regions] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => {
                  setRegion(option);
                  setExpanded(false);
                }}
                aria-pressed={region === option}
                className={`shrink-0 rounded-full border border-black px-5 py-2 text-[15px] transition ${
                  region === option ? "bg-black text-white" : "hover:bg-black/5"
                }`}
              >
                {option === "all" ? "All regions" : REGION_LABELS[option]}
              </button>
            ))}
          </div>
        )}

        {filtered.length === 0 ? (
          <p className="mt-12 text-[19px] tracking-[-0.018em]">No stories here right now.</p>
        ) : (
          <div className="mt-12 grid gap-x-3 gap-y-16 md:grid-cols-2 lg:grid-cols-3">
            {visible.map((story) => (
              <StoryCard
                key={story.id}
                story={story}
                saved={savedIds.has(story.id)}
                now={now}
                onToggleSave={() => onToggleSave(story)}
              />
            ))}
          </div>
        )}

        {filtered.length > INITIAL_COUNT && (
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            className="mt-14 rounded-full border border-black px-10 py-4 text-[14px] font-medium transition hover:bg-black hover:text-white"
          >
            {expanded ? "Show fewer" : `Show all ${filtered.length} stories`}
          </button>
        )}
      </div>
    </section>
  );
}
