"use client";

import { useSyncExternalStore } from "react";
import { CATEGORIES, REGIONS, type Story } from "./news/types";

const STORAGE_KEY = "verity:saved-stories";
const NO_STORIES: Story[] = [];
const listeners = new Set<() => void>();

let cache: { raw: string | null; stories: Story[] } = { raw: null, stories: NO_STORIES };

/** Validates a stored entry; entries saved before regions and images existed get null for both. */
function toStory(value: unknown): Story | null {
  if (typeof value !== "object" || value === null) return null;
  const entry = value as Record<string, unknown>;
  const { id, url, title, summary, publisher, publishedAt, category, region, imageUrl } = entry;
  if (
    typeof id !== "string" ||
    typeof url !== "string" ||
    typeof title !== "string" ||
    typeof summary !== "string" ||
    typeof publisher !== "string" ||
    typeof publishedAt !== "string"
  ) {
    return null;
  }
  const knownCategory = CATEGORIES.find((known) => known === category);
  if (!knownCategory) return null;
  return {
    id,
    url,
    title,
    summary,
    publisher,
    publishedAt,
    category: knownCategory,
    region: REGIONS.find((known) => known === region) ?? null,
    imageUrl: typeof imageUrl === "string" ? imageUrl : null,
  };
}

function readSaved(): Story[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === cache.raw) return cache.stories;
  let stories = NO_STORIES;
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) stories = parsed.flatMap((entry) => toStory(entry) ?? []);
    } catch {
      // Corrupt storage reads as an empty library; the next save overwrites it.
    }
  }
  cache = { raw, stories };
  return stories;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Saved stories, persisted in this browser and synced across its tabs. */
export function useSavedStories(): Story[] {
  return useSyncExternalStore(subscribe, readSaved, () => NO_STORIES);
}

export function toggleSaved(story: Story) {
  const current = readSaved();
  const next = current.some((saved) => saved.id === story.id)
    ? current.filter((saved) => saved.id !== story.id)
    : [story, ...current];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  for (const listener of listeners) listener();
}
