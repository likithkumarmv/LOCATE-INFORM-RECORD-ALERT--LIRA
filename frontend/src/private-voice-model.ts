export const voiceModel = "onnx-community/whisper-base";
export const voiceRevision = "27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c";
export const hubFile = (repo: string, revision: string, file: string) => `https://huggingface.co/${repo}/resolve/${revision}/${file}`;
const weights = [
  { file: "encoder_model_quantized.onnx", size: 23_201_314, sha: "5862993336bf33acd23736071aae2b32261d3b1b2f37780194460d4ef974dd46" },
  { file: "decoder_model_merged_quantized.onnx", size: 53_693_315, sha: "fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b" },
] as const;
const partSize = 1024 * 1024;

async function getRange(url: string, offset: number, length: number) {
  const bytes = new Uint8Array(length);
  let received = 0;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        credentials: "omit", headers: { Range: `bytes=${offset + received}-${offset + length - 1}` },
        signal: AbortSignal.timeout(90_000),
      });
      if (response.status !== 206 || !response.body) {
        await response.body?.cancel();
        throw new Error("Speech model server did not return a byte range");
      }
      const reader = response.body.getReader();
      try {
        while (received < length) {
          const { done, value } = await reader.read();
          if (done) break;
          if (received + value.length > length) { await reader.cancel(); throw new Error("Speech model range was too large"); }
          bytes.set(value, received);
          received += value.length;
        }
      } finally {
        reader.releaseLock();
      }
      if (received === length) return bytes;
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
  throw new Error("Speech model download ended early");
}

export async function cacheModelFiles(
  cacheName: string, files: readonly { url: string; size: number; sha: string }[], progress: (percent: number) => void,
) {
  const cache = await caches.open(cacheName);
  const total = files.reduce((sum, item) => sum + item.size, 0);
  let loaded = 0;
  function onPart(length: number) {
    loaded += length;
    progress(Math.min(99, Math.floor(100 * loaded / total)));
  }
  await Promise.all(files.map(async ({ url: key, size, sha }) => {
    if (await cache.match(key)) { onPart(size); return; }
    let bytes: Uint8Array<ArrayBuffer>;
    if (size < partSize) {
      const response = await fetch(key, { credentials: "omit", signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error("Speech model file is unavailable");
      bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length !== size) throw new Error("Unexpected speech model file size");
      onPart(size);
    } else {
      const locator = await fetch(key, { method: "HEAD", credentials: "omit", signal: AbortSignal.timeout(30_000) });
      if (!locator.ok) throw new Error("Speech model is unavailable");
      bytes = new Uint8Array(size);
      let cursor = 0;
      async function downloadParts() {
        while (cursor < size) {
          const offset = cursor;
          const length = Math.min(partSize, size - offset);
          cursor += length;
          bytes.set(await getRange(locator.url, offset, length), offset);
          onPart(length);
        }
      }
      await Promise.all(Array.from({ length: 6 }, downloadParts));
    }
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    if (hex !== sha) throw new Error("Speech model checksum did not match");
    await cache.put(key, new Response(bytes, { headers: { "content-length": String(size), "content-type": "application/octet-stream" } }));
  }));
  return cache;
}

export function cacheVoiceWeights(progress: (percent: number) => void) {
  // Transformers.js v3 uses its resolved Hub URL as the Cache API key.
  return cacheModelFiles("transformers-cache", weights.map(item => ({
    ...item, url: hubFile(voiceModel, voiceRevision, "onnx/" + item.file),
  })), progress);
}
