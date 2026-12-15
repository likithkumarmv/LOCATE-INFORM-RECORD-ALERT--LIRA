import { cacheVoiceWeights, voiceModel, voiceRevision } from "./private-voice-model";
import { speechSampleRate, voiceEngine, type VoiceLanguage, type VoiceRequest, type VoiceResponse } from "./private-voice-protocol";
import ortLoader from "voice-ort-loader.mjs?url";
import ortWasm from "voice-ort-engine.wasm?url";
import { env as ortEnvironment } from "onnxruntime-web";

const send = (message: VoiceResponse) => self.postMessage(message);
const progress = (percent: number) => send({ kind: "progress", percent });
type Recognize = (samples: Float32Array, language: VoiceLanguage) => string | Promise<string>;
const wasmPaths = {
  mjs: new URL(ortLoader, self.location.origin).href,
  wasm: new URL(ortWasm, self.location.origin).href,
};

async function load(language: VoiceLanguage): Promise<Recognize> {
  const backend = voiceEngine(language);
  if (backend !== "multilingual") {
    ortEnvironment.wasm.wasmPaths = wasmPaths;
    const { loadIndicRecognizer } = await import("./private-voice-indic");
    return loadIndicRecognizer(backend, progress);
  }
  const { env, pipeline } = await import("@huggingface/transformers");
  env.allowLocalModels = false;
  env.useBrowserCache = true;
  const wasm = env.backends.onnx.wasm!;
  wasm.numThreads = 1;
  wasm.proxy = false;
  wasm.wasmPaths = wasmPaths;
  await cacheVoiceWeights(progress);
  const recognize = await pipeline("automatic-speech-recognition", voiceModel, {
    revision: voiceRevision, device: "wasm", dtype: "q8",
  });
  return async (samples, language) => {
    const result = await recognize(samples, {
      language, task: "transcribe", return_timestamps: false, no_repeat_ngram_size: 3, max_new_tokens: 144,
    });
    return Array.isArray(result) ? result.map(segment => segment.text).join(" ") : result.text;
  };
}

let model: Promise<Recognize> | undefined;
self.addEventListener("message", async ({ data }: MessageEvent<VoiceRequest>) => {
  try {
    model ??= load(data.language).catch(error => { model = undefined; throw error; });
    const recognize = await model;
    if (data.kind === "prepare") { send({ kind: "ready" }); return; }
    if (data.samples.length < speechSampleRate / 2 || !data.samples.some(sample => Math.abs(sample) > 0.004)) {
      send({ kind: "result", transcript: "" }); return;
    }
    const transcript = (await recognize(data.samples, data.language)).trim().slice(0, 1500);
    send({ kind: "result", transcript });
  } catch (error) {
    console.warn("Local speech engine failed", error);
    send({ kind: "error" });
  }
});
