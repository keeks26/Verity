"use client";

import type { MicVAD } from "@ricky0123/vad-web/dist/real-time-vad";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Topic } from "@/lib/news/topics";
import type { SpeechOutput } from "./speech-output";
import type { SpeechToText } from "./speech-to-text";

export type DebriefStatus = "idle" | "loading" | "listening" | "thinking" | "speaking";

export type Caption = { speaker: "verity" | "you"; text: string };

export type VoiceLevels = { agent: number; user: number };

type Turn = { role: "user" | "assistant"; text: string };

type Engine = { stt: SpeechToText; tts: SpeechOutput };

type Session = {
  topics: readonly Topic[];
  turns: Turn[];
  vad: MicVAD | null;
  reply: AbortController | null;
  userLevel: number;
  /** Consecutive confident speech frames while Verity talks; enough of them means you're interrupting. */
  confidentFrames: number;
  /** A speech segment that began while Verity was talking: most likely her own voice echoing back. */
  ignoreSegment: boolean;
};

// The VAD's worklet and Silero model load from the CDN copy of the exact installed version.
const VAD_ASSETS = "https://cdn.jsdelivr.net/npm/@ricky0123/vad-web@0.0.31/dist/";
const BARGE_IN_PROBABILITY = 0.85;
const BARGE_IN_FRAMES = 8; // About 250 ms of confident speech; Silero v5 frames are 32 ms.
const SENTENCE_END = /[.!?…]["')\]]?\s+/;
const CAPTIONS_KEPT = 6;
const SILENT: VoiceLevels = { agent: 0, user: 0 };

function loudness(frame: Float32Array): number {
  let sum = 0;
  for (const sample of frame) sum += sample * sample;
  return Math.min(1, Math.sqrt(sum / frame.length) * 5);
}

/**
 * A spoken conversation with Verity. Listening (Silero VAD), hearing (Whisper), and speaking (Phonon)
 * run in this browser; only the text of the conversation goes to the server for Verity's replies.
 */
export function useVoiceDebrief() {
  const [status, setStatus] = useState<DebriefStatus>("idle");
  const [loadProgress, setLoadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [captions, setCaptions] = useState<Caption[]>([]);
  // Models stay loaded between debriefs; only the first one downloads them.
  const engine = useRef<Engine | null>(null);
  const session = useRef<Session | null>(null);

  const showCaption = useCallback((speaker: Caption["speaker"], text: string, continuing: boolean) => {
    setCaptions((previous) => {
      const last = previous.at(-1);
      if (continuing && last?.speaker === speaker) return [...previous.slice(0, -1), { speaker, text }];
      return [...previous.slice(-(CAPTIONS_KEPT - 1)), { speaker, text }];
    });
  }, []);

  const respond = useCallback(
    async (current: Session, { tts }: Engine) => {
      current.reply?.abort();
      const controller = new AbortController();
      current.reply = controller;
      setStatus("thinking");
      let spoken = "";
      let unsaid = "";
      try {
        const response = await fetch("/api/debrief/reply", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            topics: current.topics,
            turns: current.turns,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const result = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(result.error ?? `Verity couldn't reply (HTTP ${response.status}).`);
        }
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          showCaption("verity", (spoken += value), spoken.length > value.length);
          unsaid += value;
          // Speak each sentence as soon as it's complete instead of waiting for the whole reply.
          for (let end = SENTENCE_END.exec(unsaid); end; end = SENTENCE_END.exec(unsaid)) {
            const cut = end.index + end[0].length;
            tts.say(unsaid.slice(0, cut));
            unsaid = unsaid.slice(cut);
            setStatus("speaking");
          }
        }
        tts.say(unsaid);
        current.turns.push({ role: "assistant", text: spoken.trim() });
        current.reply = null;
        if (spoken.trim()) setStatus("speaking");
        await tts.whenIdle();
        if (session.current === current && current.reply === null) setStatus("listening");
      } catch (err) {
        if (controller.signal.aborted) {
          // Interrupted: remember what she had started to say.
          if (spoken.trim()) current.turns.push({ role: "assistant", text: `${spoken.trim()} …` });
          return;
        }
        current.reply = null;
        if (session.current !== current) return;
        setError(err instanceof Error ? err.message : "Verity couldn't reply.");
        setStatus("listening");
      }
    },
    [showCaption],
  );

  const interrupt = useCallback((current: Session, { tts }: Engine) => {
    tts.stop();
    current.reply?.abort();
    current.reply = null;
    current.ignoreSegment = false;
    current.confidentFrames = 0;
    setStatus("listening");
  }, []);

  const hearUser = useCallback(
    async (current: Session, models: Engine, audio: Float32Array) => {
      if (current.ignoreSegment) {
        current.ignoreSegment = false;
        return;
      }
      setStatus("thinking");
      try {
        const text = await models.stt.transcribe(audio);
        if (session.current !== current) return;
        // Coughs and background noise transcribe to nothing or punctuation.
        if (!/\p{L}/u.test(text)) {
          setStatus("listening");
          return;
        }
        current.turns.push({ role: "user", text });
        showCaption("you", text, false);
        await respond(current, models);
      } catch (err) {
        if (session.current !== current) return;
        setError(err instanceof Error ? err.message : "Couldn't make out what you said.");
        setStatus("listening");
      }
    },
    [respond, showCaption],
  );

  const end = useCallback(() => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    current.reply?.abort();
    engine.current?.tts.stop();
    void current.vad?.destroy();
    setStatus("idle");
  }, []);

  const start = useCallback(
    async (topics: readonly Topic[]) => {
      if (session.current) return;
      const current: Session = { topics, turns: [], vad: null, reply: null, userLevel: 0, confidentFrames: 0, ignoreSegment: false };
      session.current = current;
      setError(null);
      setCaptions([]);
      try {
        if (!engine.current) {
          setStatus("loading");
          setLoadProgress(0);
          // Loaded on demand: these pull in WebAssembly/WebGPU runtimes that only exist in the browser
          // and would otherwise be evaluated during server rendering and bloat the first page load.
          const [{ SpeechToText }, { SpeechOutput }] = await Promise.all([import("./speech-to-text"), import("./speech-output")]);
          // Whisper is almost all of the download, so it dominates the progress bar.
          const progress = { stt: 0, tts: 0 };
          const report = () => setLoadProgress(progress.stt * 0.9 + progress.tts * 0.1);
          const [stt, tts] = await Promise.all([
            SpeechToText.load((fraction) => ((progress.stt = fraction), report())),
            SpeechOutput.load((fraction) => ((progress.tts = fraction), report())),
          ]);
          engine.current = { stt, tts };
        }
        const models = engine.current;
        if (session.current !== current) return;

        // Browser-only (onnxruntime-web, AudioWorklet), so loaded on demand like the models above.
        // The package index doesn't re-export `ort`, the onnxruntime instance the VAD runs on.
        const { MicVAD, ort } = await import("@ricky0123/vad-web/dist/real-time-vad");
        current.vad = await MicVAD.new({
          model: "v5",
          baseAssetPath: VAD_ASSETS,
          // Match the onnxruntime build that's bundled, whatever version npm resolved.
          onnxWASMBasePath: `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions.web}/dist/`,
          getStream: () =>
            navigator.mediaDevices.getUserMedia({
              audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            }),
          positiveSpeechThreshold: 0.6,
          negativeSpeechThreshold: 0.45,
          redemptionMs: 700,
          preSpeechPadMs: 300,
          minSpeechMs: 300,
          onFrameProcessed: ({ isSpeech }, frame) => {
            current.userLevel = loudness(frame);
            if (!models.tts.speaking) {
              current.confidentFrames = 0;
              return;
            }
            current.confidentFrames = isSpeech > BARGE_IN_PROBABILITY ? current.confidentFrames + 1 : 0;
            if (current.confidentFrames >= BARGE_IN_FRAMES) interrupt(current, models);
          },
          onSpeechStart: () => {
            if (models.tts.speaking) current.ignoreSegment = true;
            // Talking while Verity is still thinking means you're adding to your question.
            else if (current.reply) interrupt(current, models);
          },
          onSpeechEnd: (audio) => void hearUser(current, models, audio),
        });
        if (session.current !== current) {
          void current.vad.destroy();
          return;
        }
        await current.vad.start();
        await respond(current, models);
      } catch (err) {
        if (session.current === current) end();
        if (err instanceof DOMException && err.name === "NotAllowedError") {
          setError("Verity needs microphone access to hear you. Allow it in your browser's site settings.");
        } else {
          setError(err instanceof Error ? err.message : "Couldn't start the debrief.");
        }
        setStatus("idle");
      }
    },
    [end, hearUser, interrupt, respond],
  );

  // Leaving the Debriefs tab hangs up.
  useEffect(() => end, [end]);

  const levels = useCallback((): VoiceLevels => {
    const current = session.current;
    if (!current || !engine.current) return SILENT;
    return { agent: engine.current.tts.level(), user: current.userLevel };
  }, []);

  return { status, loadProgress, error, captions, start, end, levels };
}
