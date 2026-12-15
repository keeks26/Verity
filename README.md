# Verity

A daily catch-up on world, political, tech, AI, and culture news. Two tabs:

- **Debriefs** (opens first): talk with Verity by voice. She brings up stories from the topics you pick, like a well-read friend, and you can interrupt, react, and ask follow-ups ("wait, how did that happen?").
- **Read Briefs**: the news page, with every story linking to the original reporting.

## Run it

```bash
npm install
cp .env.example .env.local   # then add your CODEX_EVERYWHERE_API_KEY
npm run dev
```

Open <http://localhost:3000>. The first load fetches every feed (a few seconds); after that, pages load from the database.

`npm run dev` applies database migrations first. With no `DATABASE_URL`, data lives in an embedded Postgres in `./.pglite`; you don't need to install anything. Read Briefs works without a key; Debriefs needs `CODEX_EVERYWHERE_API_KEY` for Verity's replies.

The first debrief downloads about 1.5 GB of voice models into the browser's cache (Whisper for hearing you, Phonon for Verity's voice); later debriefs start in a few seconds. Debriefs need a browser with WebGPU, such as recent Chrome or Edge. Headphones give the cleanest interruptions.

## Stack

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Voice, on this device | Silero VAD v5 (`@ricky0123/vad-web`) for turn-taking, Whisper large-v3-turbo on WebGPU (`@huggingface/transformers`) for speech-to-text, Phonon 31M (`phonon-tts`) for speech |
| Replies | `gpt-6.1-sol` via Codex Everywhere's OpenAI-compatible Responses API, with web search |
| 3D | three.js via React Three Fiber, custom shader |
| Database | Postgres via Drizzle ORM: embedded PGlite locally, Supabase when `DATABASE_URL` is set |
| News | RSS feeds from curated or editor-selected sources, parsed with `rss-parser` |

## Sources

Verity doesn't pick stories itself. It pulls from sources whose editors already select them, chosen for factual reliability and balance.

| Section | Source | Why |
|---|---|---|
| World & Politics: Global, United States | AllSides Headline Roundups | Each story shows left, center, and right coverage side by side |
| World & Politics: United States | Tangle | Nonpartisan newsletter that lays out both sides' arguments (podcast clips and reader essays excluded) |
| World & Politics: Global | BBC News (World), DW (World) | Public broadcasters; BBC is rated Center by AllSides |
| World & Politics: Germany | DW (Germany) | Germany's public international broadcaster, in English |
| World & Politics: India | The Hindu (National), The Indian Express (India) | National papers of record |
| World & Politics: Karnataka | The Hindu (Karnataka), The Indian Express (Bengaluru) | State and city desks |
| Technology | Techmeme, TLDR Tech | Editor-curated headlines; TLDR items link to the full daily issue |
| AI | AlphaSignal, TLDR AI | Curated AI news briefs (AlphaSignal's model cards, papers, and repos excluded) |
| Culture | ARTnews Morning Links, Artnet Bulletin, Arts & Letters Daily | Daily art-world roundups; essays and reviews picked by The Chronicle of Higher Education |

## How it works

1. `src/lib/news/feeds.ts` lists the feeds, where each one belongs (category and, for World & Politics, region), and per-feed filters that keep only curated items.
2. `src/lib/news/ingest.ts` fetches every feed in parallel and upserts headline, excerpt, image, link, and publication time into the `articles` table, keyed by a hash of the article URL. One feed failing doesn't stop the others; failures show in the UI.
3. `src/lib/news/briefing.ts` returns the 6 newest stories per source in each section and region. A page view with news older than 15 minutes refreshes in the background; the Refresh button (`POST /api/refresh`) fetches right away.
4. **Debriefs** (`src/lib/debrief/`): Silero VAD listens to the microphone and hands each finished utterance to Whisper, which transcribes it in a worker on the GPU. The transcript goes to `POST /api/debrief/reply`, which adds today's briefing and the chosen topics to the instructions and streams Verity's reply from Codex Everywhere (the key stays on the server). Each sentence is spoken by Phonon as soon as it arrives. Speaking over Verity for about a quarter of a second stops her and hands you the turn. Only text leaves the device; audio never does. The 3D sphere moves with the live loudness of Verity's voice and of yours.
5. `phonon-tts` is served unbundled from `public/vendor` (copied by `scripts/vendor-phonon.mjs` on install, dev, and build), because Turbopack's production build stalls on its threaded WebAssembly workers.

Verity shows publisher excerpts and links to the full article. It does not copy article bodies.

## Use Supabase

1. Create a Supabase project and copy the **Transaction pooler** connection string.
2. Put it in `.env.local` as `DATABASE_URL` (see `.env.example`).
3. Run `npm run db:migrate`, then `npm run dev`.

## Scripts

| Script | Does |
|---|---|
| `npm run dev` | Migrate, then start the dev server |
| `npm run typecheck` / `npm run lint` | Static checks |
| `npm run db:generate` | Create a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to the configured database |

## Not built yet

User accounts, conversation memory across debriefs, scheduled daily calls, and grouping one event's coverage across publishers.
