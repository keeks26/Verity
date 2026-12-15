import type * as Phonon from "phonon-tts";
import type { PhononTTS, SpeechStream } from "phonon-tts";

// Served unbundled from public/vendor (copied by scripts/vendor-phonon.mjs): Turbopack's production
// build stalls on the package's threaded WebAssembly workers. The package runs without a bundler.
const PHONON_MODULE = "/vendor/phonon-tts/index.js";

/**
 * Verity's voice: Phonon 31M generating speech on this device, played back sentence by sentence
 * as soon as the first 80 ms chunk is ready. Also measures its own loudness for the visual.
 */
export class SpeechOutput {
  private readonly context: AudioContext;
  private readonly analyser: AnalyserNode;
  private readonly samples: Float32Array<ArrayBuffer>;
  private readonly sources = new Set<AudioBufferSourceNode>();
  private readonly streams = new Set<SpeechStream>();
  private queue: Promise<void> = Promise.resolve();
  private playhead = 0;
  private pendingSentences = 0;
  private generation = 0;
  private idleWaiters: (() => void)[] = [];

  private constructor(private readonly tts: PhononTTS) {
    this.context = new AudioContext({ sampleRate: tts.sampleRate });
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.connect(this.context.destination);
    this.samples = new Float32Array(this.analyser.fftSize);
  }

  /** Downloads (first time only) and loads the voice. `onProgress` gets a fraction from 0 to 1. */
  static async load(onProgress: (fraction: number) => void): Promise<SpeechOutput> {
    const files = new Map<string, { loaded: number; total: number }>();
    const phonon = (await import(/* turbopackIgnore: true */ PHONON_MODULE)) as typeof Phonon;
    const tts = await phonon.PhononTTS.load({
      lang: "en",
      device: "auto",
      onProgress: ({ file, loaded, total }) => {
        files.set(file, { loaded, total: total ?? loaded });
        let sumLoaded = 0;
        let sumTotal = 0;
        for (const entry of files.values()) {
          sumLoaded += entry.loaded;
          sumTotal += entry.total;
        }
        if (sumTotal > 0) onProgress(sumLoaded / sumTotal);
      },
    });
    onProgress(1);
    return new SpeechOutput(tts);
  }

  get speaking(): boolean {
    return this.pendingSentences > 0 || this.sources.size > 0;
  }

  /** Queues a sentence; sentences play in order without gaps. */
  say(text: string) {
    const sentence = text.trim();
    if (!sentence) return;
    const generation = this.generation;
    this.pendingSentences++;
    this.queue = this.queue.then(async () => {
      try {
        if (generation !== this.generation) return;
        await this.context.resume();
        const stream = this.tts.stream(sentence);
        this.streams.add(stream);
        try {
          for await (const pcm of stream) {
            if (generation !== this.generation) break;
            this.schedule(pcm);
          }
        } finally {
          this.streams.delete(stream);
          await stream.done;
        }
      } finally {
        this.pendingSentences--;
        this.notifyIfIdle();
      }
    });
  }

  /** Stops talking immediately (when you interrupt) and drops everything queued. */
  stop() {
    this.generation++;
    for (const stream of this.streams) stream.cancel();
    for (const source of this.sources) source.stop();
    this.sources.clear();
    this.playhead = 0;
    this.notifyIfIdle();
  }

  /** Resolves once everything queued so far has been spoken (or stopped). */
  whenIdle(): Promise<void> {
    if (!this.speaking) return Promise.resolve();
    const { promise, resolve } = Promise.withResolvers<void>();
    this.idleWaiters.push(resolve);
    return promise;
  }

  /** Current output loudness from 0 to 1. */
  level(): number {
    if (this.sources.size === 0) return 0;
    this.analyser.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const sample of this.samples) sum += sample * sample;
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 5);
  }

  private schedule(pcm: Float32Array) {
    const buffer = this.context.createBuffer(1, pcm.length, this.tts.sampleRate);
    buffer.getChannelData(0).set(pcm);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.analyser);
    this.playhead = Math.max(this.playhead, this.context.currentTime);
    source.start(this.playhead);
    this.playhead += buffer.duration;
    this.sources.add(source);
    source.addEventListener("ended", () => {
      this.sources.delete(source);
      this.notifyIfIdle();
    });
  }

  private notifyIfIdle() {
    if (this.speaking) return;
    const waiters = this.idleWaiters;
    this.idleWaiters = [];
    for (const resolve of waiters) resolve();
  }
}
