/** Reads fixed public call clips, then the server or an exact-language device voice. */
let playing: HTMLAudioElement | undefined;
let stopAudio: AbortController | undefined;
let turn = 0;

/** Silences whatever is being read. */
export function hush() { turn++; stopAudio?.abort(); playing?.pause(); globalThis.speechSynthesis?.cancel(); }

async function clip(url: string) {
  const audio = new Audio(url);
  const stop = new AbortController();
  playing = audio;
  stopAudio = stop;
  try {
    await new Promise<void>((resolve, reject) => {
      const finish = () => { cleanup(); resolve(); };
      const fail = () => { cleanup(); reject(new Error("Audio unavailable")); };
      const cleanup = () => {
        audio.removeEventListener("ended", finish);
        audio.removeEventListener("error", fail);
        stop.signal.removeEventListener("abort", fail);
      };
      audio.addEventListener("ended", finish, { once: true });
      audio.addEventListener("error", fail, { once: true });
      stop.signal.addEventListener("abort", fail, { once: true });
      void audio.play().catch(fail);
    });
    return true;
  } catch {
    return false;
  } finally {
    if (playing === audio) { playing = undefined; stopAudio = undefined; }
  }
}

export async function speak(lang: string, keys: string[], words: string[]): Promise<boolean> {
  const mine = ++turn;
  stopAudio?.abort();
  playing?.pause();
  globalThis.speechSynthesis?.cancel();
  for (const [i, key] of keys.entries()) {
    if (mine !== turn) return false;
    if (key.startsWith("call_") && await clip("/audio/demo-call/" + lang + "/" + key + ".mp3")) continue;
    if (mine !== turn) return false;
    if (await clip("/v1/public/speak/" + lang + "/" + key)) continue;
    if (mine !== turn || !globalThis.speechSynthesis) return false;
    const voice = globalThis.speechSynthesis.getVoices().find(item => item.lang.toLowerCase() === (lang + "-IN").toLowerCase());
    if (!voice) return false;
    const utterance = new SpeechSynthesisUtterance(words.slice(i).join(" "));
    utterance.lang = voice.lang;
    utterance.voice = voice;
    return new Promise<boolean>(resolve => {
      utterance.onend = () => resolve(true);
      utterance.onerror = () => resolve(false);
      globalThis.speechSynthesis.speak(utterance);
    });
  }
  return mine === turn;
}
