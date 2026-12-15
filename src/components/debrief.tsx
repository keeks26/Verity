"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useVoiceDebrief, type DebriefStatus } from "@/lib/debrief/use-voice-debrief";
import { TOPIC_LABELS, TOPICS, type Topic } from "@/lib/news/topics";

// WebGL only exists in the browser; keep three.js out of the server render.
const VoiceOrb = dynamic(() => import("./voice-orb"), { ssr: false });

const STATUS_LINE: Record<Exclude<DebriefStatus, "loading">, string> = {
  idle: "Pick what you want to catch up on, then start talking.",
  listening: "Your turn. Verity's listening.",
  thinking: "Verity's thinking…",
  speaking: "Verity's talking. Jump in any time.",
};

type DebriefProps = { greeting: string; dateLabel: string | null; className: string };

export function Debrief({ greeting, dateLabel, className }: DebriefProps) {
  const { status, loadProgress, error, captions, start, end, levels } = useVoiceDebrief();
  const [topics, setTopics] = useState<Topic[]>([...TOPICS]);
  const lastVerity = captions.findLast((caption) => caption.speaker === "verity");
  const lastYou = captions.at(-1)?.speaker === "you" ? captions.at(-1) : undefined;

  function toggle(topic: Topic) {
    setTopics((current) => (current.includes(topic) ? current.filter((t) => t !== topic) : [...current, topic]));
  }

  return (
    <section className="relative isolate overflow-hidden bg-ink text-white">
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(55%_45%_at_50%_48%,rgba(70,150,255,0.26),transparent_70%)]"
      />
      <div className={`${className} flex min-h-[calc(100dvh-5.5rem)] flex-col items-center pb-16 pt-12 text-center`}>
        <p className="min-h-5 text-[14px] text-white/60">{dateLabel}</p>
        <h1 className="mt-3 font-serif text-[clamp(3rem,6vw,5.25rem)] font-light leading-[0.92] tracking-[-0.04em]">
          {greeting}, Kirtana.
        </h1>
        <p className="mt-4 text-[17px] tracking-[-0.018em] text-white/75" role="status">
          {status === "loading"
            ? `Getting Verity ready on this device… ${Math.round(loadProgress * 100)}%`
            : STATUS_LINE[status]}
        </p>
        {status === "loading" && (
          <p className="mt-1 text-[13px] text-white/50">The first time downloads about 1.5 GB of voice models; after that it starts in seconds.</p>
        )}

        <div className="relative mt-4 h-[44vh] min-h-72 w-full max-w-3xl">
          <VoiceOrb levels={levels} />
        </div>

        <div className="min-h-28 max-w-3xl" aria-live="polite">
          {lastVerity && (
            <p className="font-serif text-[clamp(1.4rem,2.3vw,1.9rem)] font-light leading-[1.15] tracking-[-0.03em] line-clamp-3">
              {lastVerity.text}
            </p>
          )}
          {lastYou && <p className="mt-3 text-[15px] text-white/60">You: {lastYou.text}</p>}
        </div>

        {status === "idle" && (
          <div className="mt-4 flex max-w-3xl flex-wrap justify-center gap-2" role="group" aria-label="Topics to talk about">
            {TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => toggle(topic)}
                aria-pressed={topics.includes(topic)}
                className={`rounded-full border px-4 py-2 text-[14px] transition ${
                  topics.includes(topic) ? "border-white bg-white text-ink" : "border-white/40 text-white/80 hover:border-white"
                }`}
              >
                {TOPIC_LABELS[topic]}
              </button>
            ))}
          </div>
        )}

        <div className="mt-8">
          {status === "idle" ? (
            <button
              type="button"
              onClick={() => start(topics)}
              disabled={topics.length === 0}
              className="rounded-full bg-lime px-10 py-4 text-[14px] font-medium text-ink transition hover:bg-lime/85 disabled:opacity-60"
            >
              Start debrief
            </button>
          ) : (
            <button
              type="button"
              onClick={end}
              className="rounded-full border border-white px-10 py-4 text-[14px] font-medium transition hover:bg-white hover:text-ink"
            >
              {status === "loading" ? "Cancel" : "End debrief"}
            </button>
          )}
        </div>

        {error && <p className="mt-5 max-w-xl text-[14px] text-red-300">{error}</p>}
        <p className="mt-6 max-w-md text-[13px] text-white/50">
          Talk like you would to a friend: “wait, really?” or “how did that happen?” Interrupt whenever you like.
        </p>
      </div>
    </section>
  );
}
