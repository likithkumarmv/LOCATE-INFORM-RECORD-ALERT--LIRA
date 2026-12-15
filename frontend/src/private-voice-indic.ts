import { WhisperFeatureExtractor } from "@huggingface/transformers";
import { env, InferenceSession, Tensor } from "onnxruntime-web";
import { cacheModelFiles, hubFile } from "./private-voice-model";
import { speechSampleRate } from "./private-voice-protocol";

const source = "ippocode/indic-asr-onnx";
const revision = "1f6243ec6dffc4de2db84fe1446576d1ff52c252";
const models = {
  kn: {
    encoder: "6bf330b8f761f0742a5ac3cd540fae063eb42eaf69350d0454233bdaf42151ce",
    decoder: "5c4990b7ff189bc760167bd1ba759eee86551b5ac4b6227c9e8effef2c0acbb7",
  },
  te: {
    encoder: "c429168b353ccc9b4cc958c33e0f5ee9eb4a3f395c021fc63c6c62d473ebe431",
    decoder: "b8826b9c860ae9d910e53654cad66aed00f08647e185e68140da309d1d6d59f3",
  },
} as const;

export async function loadIndicRecognizer(language: keyof typeof models, progress: (percent: number) => void) {
  const folder = "models/whisper-tiny-" + language + "/";
  const files = [
    { file: "encoder.int8.onnx", size: 12_926_471, sha: models[language].encoder },
    { file: "decoder.int8.onnx", size: 89_846_458, sha: models[language].decoder },
    { file: "tokens.txt", size: 816_730, sha: "b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126" },
  ].map(item => ({ ...item, url: hubFile(source, revision, folder + item.file) }));
  const cache = await cacheModelFiles("lira-voice-indic-v1", files, progress);
  const [encoderBytes, decoderBytes, vocabulary] = await Promise.all(files.map(async item => {
    const response = await cache.match(item.url);
    if (!response) throw new Error("Speech model was evicted during initialization");
    return response.arrayBuffer();
  }));
  const tokens = new Map<number, string>();
  for (const entry of new TextDecoder().decode(vocabulary).trim().split(/\r?\n/)) {
    const [base64, id] = entry.split(" ");
    if (base64 && id) tokens.set(Number(id), base64);
  }
  const sessionOptions = { executionProviders: ["wasm"] };
  env.wasm.numThreads = 1;
  env.wasm.proxy = false;
  const [encoder, decoder] = await Promise.all([
    InferenceSession.create(encoderBytes!, sessionOptions),
    InferenceSession.create(decoderBytes!, sessionOptions),
  ]);
  const extractor = new WhisperFeatureExtractor({
    feature_size: 80, hop_length: 160, n_fft: 400, n_samples: 480_000, nb_max_frames: 3000, sampling_rate: speechSampleRate,
  });
  const eos = 50_257;
  const cacheShape = [4, 1, 448, 384];
  const cacheElements = cacheShape.reduce((product, size) => product * size);
  const vocabularySize = 51_865;
  const whisperPrompt = [50_258n, language === "kn" ? 50_306n : 50_299n, 50_359n, 50_363n];

  return async (samples: Float32Array) => {
    const paddedLength = Math.min(480_000, samples.length + 2 * speechSampleRate);
    const { input_features: features } = await extractor(samples, { max_length: paddedLength });
    const mel = new Tensor("float32", features.data as Float32Array, features.dims);
    let cross: Awaited<ReturnType<InferenceSession["run"]>>;
    try { cross = await encoder.run({ mel }); }
    finally { mel.dispose(); }
    const bytes: number[] = [];
    let key: Tensor = new Tensor("float32", new Float32Array(cacheElements), cacheShape);
    let value: Tensor = new Tensor("float32", new Float32Array(cacheElements), cacheShape);
    let prompt = whisperPrompt;
    let offset = 0n;
    try {
      for (let index = 0; index < 225; index++) {
        const input = new Tensor("int64", BigInt64Array.from(prompt), [1, prompt.length]);
        const position = new Tensor("int64", BigInt64Array.of(offset), [1]);
        let output: Awaited<ReturnType<InferenceSession["run"]>>;
        try {
          output = await decoder.run({
            ...cross, tokens: input, offset: position, in_n_layer_self_k_cache: key, in_n_layer_self_v_cache: value,
          });
        } finally { input.dispose(); position.dispose(); }
        key.dispose(); value.dispose();
        key = output.out_n_layer_self_k_cache!;
        value = output.out_n_layer_self_v_cache!;
        const logits = output.logits!.data as Float32Array;
        const start = logits.length - vocabularySize;
        let next = eos;
        for (let id = 0; id < eos; id++) if (logits[start + id]! > logits[start + next]!) next = id;
        output.logits!.dispose();
        if (next === eos) break;
        const piece = tokens.get(next);
        if (!piece) break;
        for (const char of atob(piece)) bytes.push(char.charCodeAt(0));
        offset += BigInt(prompt.length);
        prompt = [BigInt(next)];
      }
    } finally {
      key.dispose(); value.dispose();
      for (const tensor of Object.values(cross)) tensor.dispose();
    }
    return new TextDecoder().decode(Uint8Array.from(bytes), { stream: true });
  };
}
