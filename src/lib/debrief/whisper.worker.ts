/// <reference lib="webworker" />
import { pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import type { WhisperRequest, WhisperResponse } from "./speech-to-text";

// Whisper large-v3-turbo: the most accurate local model on Indian-accented English in published tests.
// The fp16 encoder plus 4-bit decoder is about 1.4 GB, downloaded once and kept in the browser cache.
const MODEL = "onnx-community/whisper-large-v3-turbo";

let transcriber: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

function post(message: WhisperResponse) {
  self.postMessage(message);
}

function load(): Promise<AutomaticSpeechRecognitionPipeline> {
  transcriber ??= (async () => {
    const asr = (await pipeline("automatic-speech-recognition", MODEL, {
      device: "webgpu",
      dtype: { encoder_model: "fp16", decoder_model_merged: "q4" },
      progress_callback: (info) => {
        if (info.status === "progress_total") post({ type: "progress", loaded: info.loaded, total: info.total });
      },
    })) as AutomaticSpeechRecognitionPipeline;
    // Compile the GPU shaders now so the first real turn isn't slow.
    await asr(new Float32Array(16_000), { language: "en", task: "transcribe" });
    return asr;
  })();
  return transcriber;
}

self.addEventListener("message", async (event: MessageEvent<WhisperRequest>) => {
  const request = event.data;
  try {
    if (request.type === "load") {
      await load();
      post({ type: "ready" });
      return;
    }
    const asr = await load();
    const output = await asr(request.audio, { language: "en", task: "transcribe" });
    const text = (Array.isArray(output) ? output.map((part) => part.text).join(" ") : output.text).trim();
    post({ type: "result", id: request.id, text });
  } catch (error) {
    // A failed load must be retryable rather than cached forever.
    if (request.type === "load") transcriber = null;
    post({
      type: "error",
      id: request.type === "transcribe" ? request.id : undefined,
      message: error instanceof Error ? error.message : String(error),
    });
  }
});
