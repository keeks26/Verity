import { Brand } from "./brand";

export function BriefingSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading today's news">
      <header className="mx-auto max-w-[1440px] px-6 py-5 sm:px-11">
        <Brand />
      </header>
      <div className="mx-auto max-w-[1440px] animate-pulse px-6 pt-14 sm:px-11 sm:pt-20">
        <div className="lg:pl-[12%]">
          <div className="h-4 w-40 rounded bg-black/10" />
          <div className="mt-6 h-20 w-3/4 max-w-3xl rounded-lg bg-black/10" />
          <div className="mt-6 h-5 w-72 rounded bg-black/10" />
          <div className="mt-16 aspect-[16/9] w-full max-w-4xl rounded-2xl bg-black/5" />
        </div>
      </div>
    </div>
  );
}
