export const speechSampleRate = 16_000;
export const voiceLanguages = { kn: "ಕನ್ನಡ", en: "English", ta: "தமிழ்", te: "తెలుగు", mr: "मराठी" } as const;
export type VoiceLanguage = keyof typeof voiceLanguages;
export const voiceEngine = (language: VoiceLanguage) => language === "kn" || language === "te" ? language : "multilingual";
export type VoiceRequest = { kind: "prepare"; language: VoiceLanguage } | { kind: "transcribe"; language: VoiceLanguage; samples: Float32Array };
export type VoiceResponse = { kind: "progress"; percent: number } | { kind: "ready" } | { kind: "result"; transcript: string } | { kind: "error" };
