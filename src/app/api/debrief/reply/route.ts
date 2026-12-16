import { debriefInstructions, greetingPrompt } from "@/lib/debrief/instructions";
import { getBriefing } from "@/lib/news/briefing";
import { isTopic, TOPICS, type Topic } from "@/lib/news/topics";

const BASE_URL = "https://codex-everywhere.com/v1";
// Sol only. gpt-6-sol is flagged by Codex Everywhere as degraded on its Plus pool; 6.1 is the same tier without the warning.
const MODEL = "gpt-6.1-sol";
const MAX_TURNS = 30;
const MAX_TURN_CHARS = 2_000;
// Web search adds citations like "([site.com](https://…))" or "([a.com](…), [b.com](…))" to the text no
// matter what the instructions say. URLs can contain parentheses, so they match lazily up to the closer.
const CITATION = /\s*\(\s*\[[^\]\n]*\]\(\S*?\)(?:\s*[,;]\s*\[[^\]\n]*\]\(\S*?\))*\s*\)/g;
const LINK = /\[([^\]\n]*)\]\(\S*?\)/g;
const COMPLETE_LINK = /^\[[^\]\n]*\]\(\S*?\)/;
const LONGEST_LINK = 600;

function isPending(text: string, start: number): boolean {
  return text.length - start < LONGEST_LINK && !text.includes("\n", start);
}

/**
 * Splits streamed text into what can be spoken now and a citation or link that may still be arriving.
 * A citation is held whole until its closing parenthesis arrives, so it never reaches speech half-removed.
 */
function speakable(raw: string): [ready: string, held: string] {
  const text = raw.replace(CITATION, "");
  const citation = text.search(/\(\s*\[/);
  let cut = text.length;
  if (citation !== -1 && isPending(text, citation)) cut = citation;
  else if (text.endsWith("(")) cut -= 1;
  const bracket = text.lastIndexOf("[", cut - 1);
  if (bracket !== -1 && isPending(text, bracket) && !COMPLETE_LINK.test(text.slice(bracket, cut))) cut = bracket;
  return [text.slice(0, cut).replace(LINK, "$1"), text.slice(cut)];
}

/** The listener's IANA time zone, for story times she can relate to; UTC when missing or unknown. */
function timeZoneOf(value: unknown): string {
  if (typeof value !== "string") return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
}

type Turn = { role: "user" | "assistant"; text: string };

function isTurn(value: unknown): value is Turn {
  if (typeof value !== "object" || value === null) return false;
  const { role, text } = value as Record<string, unknown>;
  return (role === "user" || role === "assistant") && typeof text === "string";
}

/**
 * One spoken turn from Verity. The browser sends the conversation so far (its own speech-to-text
 * transcripts and Verity's earlier replies); the reply streams back as plain text so speech can
 * start on the first sentence.
 */
export async function POST(request: Request) {
  // Only this app's pages may spend the API key.
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return Response.json({ error: "Unexpected request origin." }, { status: 403 });
  }
  const apiKey = process.env.CODEX_EVERYWHERE_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "Voice debriefs need CODEX_EVERYWHERE_API_KEY in .env.local." }, { status: 503 });
  }

  const body: unknown = await request.json().catch(() => null);
  const { topics, turns, timeZone } = (body ?? {}) as { topics?: unknown; turns?: unknown; timeZone?: unknown };
  const chosen: Topic[] = Array.isArray(topics) && topics.length > 0 ? topics.filter(isTopic) : [...TOPICS];
  if (chosen.length === 0 || !Array.isArray(turns) || !turns.every(isTurn)) {
    return Response.json({ error: "Expected topics and the conversation so far." }, { status: 400 });
  }

  const conversation = turns.slice(-MAX_TURNS).map((turn) => ({ role: turn.role, content: turn.text.slice(0, MAX_TURN_CHARS) }));
  const input = conversation.length > 0 ? conversation : [{ role: "developer", content: greetingPrompt(chosen) }];

  const upstream = await fetch(`${BASE_URL}/responses`, {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    signal: request.signal,
    body: JSON.stringify({
      model: MODEL,
      // Without explicit instructions Codex Everywhere falls back to Codex's coding-agent prompt.
      instructions: debriefInstructions(await getBriefing(), chosen, Date.now(), timeZoneOf(timeZone)),
      input,
      stream: true,
      store: false,
      reasoning: { effort: "low" },
      tools: [{ type: "web_search" }],
      // Same briefing all day: lets the provider reuse the cached prompt across turns.
      prompt_cache_key: `verity-debrief-${new Date().toISOString().slice(0, 10)}`,
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text();
    console.error("Codex Everywhere request failed", upstream.status, detail);
    return Response.json({ error: `Verity couldn't think of a reply (provider returned ${upstream.status}).` }, { status: 502 });
  }

  // Server-sent events in, plain text deltas out, without web-search citations.
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffered = "";
  let held = "";
  const text = upstream.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffered += decoder.decode(chunk, { stream: true });
        const events = buffered.split("\n\n");
        buffered = events.pop() ?? "";
        for (const event of events) {
          const data = event
            .split("\n")
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trim())
            .join("\n");
          if (!data || data === "[DONE]") continue;
          const parsed = JSON.parse(data) as { type?: string; delta?: string; error?: { message?: string }; response?: { error?: { message?: string } } };
          if (parsed.type === "response.output_text.delta" && parsed.delta) {
            const [ready, rest] = speakable(held + parsed.delta);
            held = rest;
            if (ready) controller.enqueue(encoder.encode(ready));
          } else if (parsed.type === "error" || parsed.type === "response.failed") {
            const message = parsed.error?.message ?? parsed.response?.error?.message ?? "The reply failed.";
            controller.error(new Error(message));
            return;
          }
        }
      },
      flush(controller) {
        const rest = held.replace(CITATION, "").replace(LINK, "$1");
        if (rest) controller.enqueue(encoder.encode(rest));
      },
    }),
  );

  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}
