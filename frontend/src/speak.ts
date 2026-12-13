/** Reads fixed sentences in a real Kannada voice from the server; falls back to the device's own voice if that is not set up. */
let playing: HTMLAudioElement | undefined;
let turn = 0;

/** Silences whatever is being read. */
export function hush() { turn++; playing?.pause(); globalThis.speechSynthesis?.cancel(); }

export async function speak(lang: string, keys: string[], words: string[]) {
  const mine = ++turn;
  playing?.pause();
  globalThis.speechSynthesis?.cancel();
  for (const [i, key] of keys.entries()) {
    if (mine !== turn) return;
    playing = new Audio("/v1/public/speak/" + lang + "/" + key);
    try {
      await playing.play();
      await new Promise(done => playing!.addEventListener("ended", done, { once: true }));
    } catch {
      const voice = new SpeechSynthesisUtterance(words.slice(i).join(" "));
      voice.lang = lang + "-IN";
      globalThis.speechSynthesis?.speak(voice);
      return;
    }
  }
}
