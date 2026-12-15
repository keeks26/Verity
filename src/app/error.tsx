"use client";

import { Brand } from "@/components/brand";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className="mx-auto max-w-[1440px] px-6 py-5 sm:px-11">
      <Brand />
      <div className="mt-24 max-w-xl lg:ml-[12%]">
        <h1 className="font-serif text-[clamp(2.75rem,5vw,4.45rem)] font-light leading-[0.96] tracking-[-0.04em]">
          Today&apos;s news couldn&apos;t load.
        </h1>
        <p className="mt-6 text-[19px] tracking-[-0.018em]">
          {error.digest ? `Server error (${error.digest}).` : error.message}
        </p>
        <button
          type="button"
          onClick={retry}
          className="mt-8 rounded-full bg-ink px-10 py-4 text-[14px] font-medium text-white transition hover:bg-black/80"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
