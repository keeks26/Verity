export type WhisperRequest = { type: "load" } | { type: "transcribe"; id: number; audio: Float32Array };

export type WhisperResponse =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready" }
  | { type: "result"; id: number; text: string }
  | { type: "error"; id?: number; message: string };

type Pending = { resolve: (text: string) => void; reject: (error: Error) => void };

/** Whisper running on this device in a worker (WebGPU); audio never leaves the browser. */
export class SpeechToText {
  private readonly pending = new Map<number, Pending>();
  private nextId = 0;

  private constructor(private readonly worker: Worker) {
    worker.addEventListener("message", (event: MessageEvent<WhisperResponse>) => {
      const message = event.data;
      if ((message.type !== "result" && message.type !== "error") || message.id === undefined) return;
      const request = this.pending.get(message.id);
      if (!request) return;
      this.pending.delete(message.id);
      if (message.type === "result") request.resolve(message.text);
      else request.reject(new Error(message.message));
    });
  }

  /** Downloads (first time only) and warms up the model. `onProgress` gets a fraction from 0 to 1. */
  static async load(onProgress: (fraction: number) => void): Promise<SpeechToText> {
    if (!("gpu" in navigator)) throw new Error("Hearing you needs WebGPU. Use a recent Chrome or Edge.");
    const worker = new Worker(new URL("./whisper.worker.ts", import.meta.url), { type: "module" });
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    const onMessage = (event: MessageEvent<WhisperResponse>) => {
      const message = event.data;
      if (message.type === "progress" && message.total > 0) onProgress(message.loaded / message.total);
      else if (message.type === "ready") resolve();
      else if (message.type === "error" && message.id === undefined) reject(new Error(message.message));
    };
    worker.addEventListener("message", onMessage);
    worker.postMessage({ type: "load" } satisfies WhisperRequest);
    try {
      await promise;
    } catch (error) {
      worker.terminate();
      throw error;
    } finally {
      worker.removeEventListener("message", onMessage);
    }
    onProgress(1);
    return new SpeechToText(worker);
  }

  transcribe(audio: Float32Array): Promise<string> {
    const id = this.nextId++;
    const { promise, resolve, reject } = Promise.withResolvers<string>();
    this.pending.set(id, { resolve, reject });
    this.worker.postMessage({ type: "transcribe", id, audio } satisfies WhisperRequest, [audio.buffer]);
    return promise;
  }
}
