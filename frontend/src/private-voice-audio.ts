import { speechSampleRate } from "./private-voice-protocol";

const captureLimitMs = 20_000;

export async function recordVoice(signal: AbortSignal, listening: (finish: () => void) => void) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    video: false,
  });
  try {
    signal.throwIfAborted();
    const recorder = new MediaRecorder(stream);
    const blob = await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      const finish = () => { if (recorder.state !== "inactive") recorder.stop(); };
      const abort = () => { finish(); reject(signal.reason); };
      const timer = window.setTimeout(finish, captureLimitMs);
      const cleanup = () => { clearTimeout(timer); signal.removeEventListener("abort", abort); };
      recorder.ondataavailable = event => { if (!signal.aborted && event.data.size) chunks.push(event.data); };
      recorder.onstop = () => { cleanup(); resolve(new Blob(chunks, { type: recorder.mimeType })); };
      recorder.onerror = () => { cleanup(); reject(new Error("Microphone recording failed")); };
      signal.addEventListener("abort", abort, { once: true });
      try {
        recorder.start();
        listening(finish);
      } catch (error) {
        cleanup();
        reject(error);
      }
    });
    return blob;
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}

export async function toVoiceSamples(blob: Blob) {
  if (!blob.size) return new Float32Array(0);
  const audio = new AudioContext();
  try {
    const decoded = await audio.decodeAudioData(await blob.arrayBuffer());
    const frameCount = Math.max(1, Math.ceil(Math.min(decoded.duration, captureLimitMs / 1000) * speechSampleRate));
    const converter = new OfflineAudioContext(1, frameCount, speechSampleRate);
    const source = converter.createBufferSource();
    source.buffer = decoded;
    source.connect(converter.destination);
    source.start();
    return (await converter.startRendering()).getChannelData(0);
  } finally {
    await audio.close();
  }
}
