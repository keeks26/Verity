"use client";

import { useEffect, useRef, useState } from "react";
import { CATEGORIES, CATEGORY_LABELS, type Briefing as BriefingData, type Category } from "@/lib/news/types";
import { toggleSaved, useSavedStories } from "@/lib/saved-stories";
import { relativeTime, useNow } from "@/lib/use-now";
import { Brand } from "./brand";
import { CategorySection } from "./category-section";
import { Debrief } from "./debrief";
import { StoryCard } from "./story-card";

/** Debriefs is the voice conversation; Read Briefs is the news page, with Saved inside it. */
type View = "debrief" | "read" | "saved";

const PAGE = "mx-auto max-w-[1440px] px-6 sm:px-11";

export function Briefing({ initial }: { initial: BriefingData }) {
  const [briefing, setBriefing] = useState(initial);
  const [view, setView] = useState<View>("debrief");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = useSavedStories();
  const now = useNow();
  // Section to scroll to once the Read Briefs page is back on screen.
  const pendingSection = useRef<Category | null>(null);

  useEffect(() => {
    if (view !== "read" || !pendingSection.current) return;
    document.getElementById(pendingSection.current)?.scrollIntoView();
    pendingSection.current = null;
  }, [view]);

  async function refresh() {
    setRefreshing(true);
    setError(null);
    try {
      const response = await fetch("/api/refresh", { method: "POST" });
      if (!response.ok) throw new Error(`Refresh failed (HTTP ${response.status}).`);
      setBriefing((await response.json()) as BriefingData);
    } catch (err) {
      setError(err instanceof TypeError ? "Can't reach the Verity server." : (err as Error).message);
    } finally {
      setRefreshing(false);
    }
  }

  const savedIds = new Set(saved.map((story) => story.id));
  const lead = briefing.stories.find((story) => story.imageUrl) ?? briefing.stories[0];
  const publisherCount = new Set(briefing.stories.map((story) => story.publisher)).size;

  let status: string;
  if (refreshing) status = "Fetching the latest from publishers…";
  else if (error) status = briefing.stories.length > 0 ? `${error} Showing the stories you already had.` : error;
  else {
    status = `${briefing.stories.length} stories from ${publisherCount} publishers`;
    if (briefing.lastFetchedAt && now !== null) status += `, updated ${relativeTime(briefing.lastFetchedAt, now)}`;
  }

  const hour = now === null ? null : new Date(now).getHours();
  const greeting = hour === null ? "Hello" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const dateLabel =
    now === null ? null : new Date(now).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  const refreshButton = (className: string) => (
    <button
      type="button"
      onClick={refresh}
      disabled={refreshing}
      className={`flex shrink-0 items-center gap-2 rounded-full text-[14px] font-medium transition disabled:opacity-60 ${className}`}
    >
      <svg viewBox="0 0 24 24" className={`size-4 ${refreshing ? "animate-spin" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4.5h-4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {refreshing ? "Refreshing" : "Refresh"}
    </button>
  );

  return (
    <>
      <header className="sticky top-0 z-30 bg-paper/95 backdrop-blur">
        <div className={`${PAGE} flex items-center gap-x-6 py-5 sm:gap-x-10`}>
          <button type="button" onClick={() => setView("debrief")} aria-label="Verity, debriefs">
            <Brand />
          </button>
          <div className="flex rounded-full border border-black p-1 text-[15px]" role="tablist" aria-label="Verity">
            {(
              [
                ["debrief", "Debriefs"],
                ["read", "Read Briefs"],
              ] as const
            ).map(([tab, label]) => {
              const selected = tab === "debrief" ? view === "debrief" : view !== "debrief";
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setView(tab)}
                  className={`rounded-full px-4 py-2 transition sm:px-5 ${selected ? "bg-ink text-white" : "hover:bg-black/5"}`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          {view !== "debrief" && refreshButton("ml-auto bg-ink px-6 py-3.5 text-white hover:bg-black/80 sm:px-8")}
        </div>
        {view !== "debrief" && (
          <nav className={`${PAGE} -mt-1 flex gap-5 overflow-x-auto pb-4 text-[17px] tracking-[-0.01em]`}>
            {CATEGORIES.map((category) => (
              <a
                key={category}
                href={`#${category}`}
                onClick={(event) => {
                  if (view === "read") return;
                  event.preventDefault();
                  pendingSection.current = category;
                  setView("read");
                }}
                className="shrink-0 hover:underline hover:underline-offset-4"
              >
                {CATEGORY_LABELS[category]}
              </a>
            ))}
            <button
              type="button"
              onClick={() => setView("saved")}
              aria-current={view === "saved" ? "page" : undefined}
              className={`shrink-0 hover:underline hover:underline-offset-4 ${view === "saved" ? "underline underline-offset-4" : ""}`}
            >
              Saved{saved.length > 0 && ` (${saved.length})`}
            </button>
          </nav>
        )}
      </header>

      <main>
        {view === "debrief" ? (
          <Debrief greeting={greeting} dateLabel={dateLabel} className={PAGE} />
        ) : view === "read" ? (
          <>
            <section className={`${PAGE} pb-20 pt-14 sm:pt-20`}>
              <div className="lg:pl-[12%]">
                <p className="min-h-5 text-[14px] tracking-[-0.01em] text-black/60">{dateLabel}</p>
                <h1 className="mt-4 font-serif text-[clamp(3.5rem,7vw,6.125rem)] font-light leading-[0.9] tracking-[-0.04em]">
                  {greeting}, Kirtana.
                </h1>
                <p className="mt-6 text-[19px] leading-[1.3] tracking-[-0.018em]">Here&apos;s what&apos;s happening around you</p>
                <p role="status" className={`mt-3 text-[14px] ${error ? "text-red-700" : "text-black/60"}`}>
                  {status}
                </p>
              </div>

              {lead && (
                <div className="mt-16 lg:pl-[12%]">
                  <StoryCard
                    story={lead}
                    lead
                    showCategory
                    saved={savedIds.has(lead.id)}
                    now={now}
                    onToggleSave={() => toggleSaved(lead)}
                  />
                </div>
              )}
              {briefing.stories.length === 0 && (
                <p className="mt-16 text-[19px] lg:pl-[12%]">No stories yet. Refresh to fetch the latest from publishers.</p>
              )}
            </section>

            {CATEGORIES.map((category, index) => (
              <CategorySection
                key={category}
                category={category}
                stories={briefing.stories.filter((story) => story.category === category && story.id !== lead?.id)}
                tinted={index % 2 === 0}
                savedIds={savedIds}
                now={now}
                onToggleSave={toggleSaved}
              />
            ))}
          </>
        ) : (
          <section className={`${PAGE} pb-28 pt-14 sm:pt-20`}>
            <h1 className="font-serif text-[clamp(3.5rem,7vw,6.125rem)] font-light leading-[0.9] tracking-[-0.04em] lg:pl-[12%]">
              Saved for later.
            </h1>
            <p className="mt-6 text-[19px] tracking-[-0.018em] lg:pl-[12%]">Kept in this browser.</p>
            <div className="mt-14 border-t border-black/70 pt-12">
              {saved.length === 0 ? (
                <p className="text-[19px] tracking-[-0.018em]">Nothing saved yet. Tap the bookmark on any story to keep it here.</p>
              ) : (
                <div className="grid gap-x-3 gap-y-16 md:grid-cols-2 lg:grid-cols-3">
                  {saved.map((story) => (
                    <StoryCard
                      key={story.id}
                      story={story}
                      showCategory
                      saved
                      now={now}
                      onToggleSave={() => toggleSaved(story)}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {view !== "debrief" && (
        <footer className="bg-ink text-white">
          <div className={`${PAGE} grid gap-12 py-20 md:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1.2fr]`}>
            <div>
              <h2 className="font-serif text-[31px] font-light tracking-[-0.04em]">Verity</h2>
              <p className="mt-6 max-w-sm text-[15px] leading-[1.35] text-white/80">
                A daily catch-up built from editors&apos; picks: balanced roundups, public broadcasters, and curated digests.
              </p>
            </div>
            <div>
              <h2 className="font-serif text-[31px] font-light tracking-[-0.04em]">Sources</h2>
              <ul className="mt-6 space-y-1.5 text-[15px] text-white/80">
                {[...new Set(briefing.stories.map((story) => story.publisher))].sort().map((publisher) => (
                  <li key={publisher}>{publisher}</li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="font-serif text-[31px] font-light tracking-[-0.04em]">Status</h2>
              <p className="mt-6 text-[15px] text-white/80">{status}.</p>
              {!refreshing && briefing.failures.length > 0 && (
                <p className="mt-3 text-[15px] text-white/80">
                  Couldn&apos;t update:{" "}
                  {briefing.failures.map((failure) => `${failure.publisher} (${failure.reason})`).join(", ")}.
                </p>
              )}
              {refreshButton("mt-8 bg-lime px-8 py-4 text-ink hover:bg-lime/85")}
            </div>
          </div>
        </footer>
      )}
    </>
  );
}
