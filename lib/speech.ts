import type { Language } from "@/content/levels";

const TAGS: Record<Language, string> = { fa: "fa-IR", en: "en-GB", tr: "tr-TR" };

/** Voices often arrive after the first request, so give the browser a moment. */
function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const ready = window.speechSynthesis.getVoices();
  if (ready.length > 0) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const finish = () => {
      window.clearTimeout(timer);
      window.speechSynthesis.removeEventListener("voiceschanged", finish);
      resolve(window.speechSynthesis.getVoices());
    };
    const timer = window.setTimeout(finish, 900);
    window.speechSynthesis.addEventListener("voiceschanged", finish);
  });
}

export async function pronounce(word: string, language: Language): Promise<"spoken" | "no-voice" | "failed"> {
  if (!("speechSynthesis" in window)) return "no-voice";
  const voices = await loadVoices();
  const voice = voices.find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(language));
  if (!voice) return "no-voice";
  window.speechSynthesis.cancel();
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.voice = voice;
    utterance.lang = voice.lang || TAGS[language];
    utterance.rate = 0.85;
    utterance.onend = () => resolve("spoken");
    utterance.onerror = (event) => resolve(event.error === "canceled" || event.error === "interrupted" ? "spoken" : "failed");
    window.speechSynthesis.speak(utterance);
  });
}
