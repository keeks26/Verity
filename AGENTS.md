<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Owner feedback

Kirtana's decisions and feedback. Keep to them, and add new feedback here when she gives it.

### Verity's voice (`src/lib/debrief/instructions.ts`)

- Keep it conversational, like a friend catching her up, never a newsreader.
- Explain the political background (who's who, what led here, what's at stake) without waiting to be asked.
- No repeated apologies for things that aren't Verity's fault; apologize once only for a real mistake.
- Replies use only GPT Sol (`gpt-6.1-sol` via Codex Everywhere).

### News

- Only already-curated, reliable, balanced sources; Verity does no curation of its own beyond per-source caps.
- The hero subtitle stays exactly "Here's what's happening around you". No "Verity promise" section.

### Look

- The sphere follows her reference image: glossy, swirling blue water and ice, smooth and sharp, with subtle curves.
- Keep its motion: swells, flowing swirls, slow spin, choppier while Verity speaks.
- Rejected: the flat-based "mountain" shape, the jelly look, and the half-ice, half-water look.

### Working with her

- Short, plain-language explanations.
- Research before big decisions.
- Never commit or push keys; secrets live only in `.env.local`.
