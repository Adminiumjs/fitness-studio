/**
 * Which of the app's eight languages a page speaks: the person's own choice (the language menu, kept in this browser),
 * else the language on their account or in Adminium, else the browser's, else English. A tag is matched to one of the
 * eight by its language and, for Chinese, by its script or region.
 */
import { createStore, useStore } from "../state/store.ts";

export const LANGUAGES = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"] as const;
export type Language = (typeof LANGUAGES)[number];

/** Each language in its own words, for the menu. */
export const NATIVE: Record<Language, string> = {
  "en-US": "English",
  "de-DE": "Deutsch",
  "fr-FR": "Français",
  "da-DK": "Dansk",
  "cs-CZ": "Čeština",
  "ar-EG": "العربية",
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
};
/** The short mark on the header's button. */
export const SHORT: Record<Language, string> = { "en-US": "EN", "de-DE": "DE", "fr-FR": "FR", "da-DK": "DA", "cs-CZ": "CS", "ar-EG": "ع", "zh-CN": "简", "zh-TW": "繁" };

/** One of the eight for a BCP 47 tag, or null. */
export function matchLanguage(tag: string | null | undefined): Language | null {
  if (typeof tag !== "string" || tag.trim() === "") return null;
  const t = tag.trim().toLowerCase().replace(/_/g, "-");
  const exact = LANGUAGES.find((l) => l.toLowerCase() === t);
  if (exact !== undefined) return exact;
  const base = t.split("-")[0]!;
  if (base === "zh") return /(^|-)(hant|tw|hk|mo)(-|$)/.test(t) ? "zh-TW" : "zh-CN";
  return LANGUAGES.find((l) => l.split("-")[0] === base) ?? null;
}

/** The first of these that is one of the eight, else English. */
export function pickLanguage(...candidates: readonly (string | null | undefined)[]): Language {
  for (const c of candidates) {
    const hit = matchLanguage(c);
    if (hit !== null) return hit;
  }
  return "en-US";
}

const KEPT = "fitness-language";

/** The choice this browser kept, or null. */
export function keptLanguage(): Language | null {
  try {
    return matchLanguage(globalThis.localStorage?.getItem(KEPT));
  } catch {
    return null;
  }
}

/** The browser's languages, in its order. */
export const browserLanguages = (): readonly string[] => (typeof navigator === "undefined" ? [] : (navigator.languages ?? [navigator.language]));

export const languageStore = createStore<{ language: Language }>({ language: "en-US" });
export const useLanguage = (): Language => useStore(languageStore, (s) => s.language);

/**
 * Speak this language, once its words are here; `keep`: the person chose it, so the browser keeps it. Words that can't be
 * fetched leave the page in the language it has.
 */
export async function setLanguage(language: Language, keep = false): Promise<void> {
  try {
    await (await import("./load.ts")).loadWords(language);
  } catch {
    return;
  }
  languageStore.set({ language });
  if (typeof document !== "undefined") document.documentElement.lang = language;
  if (!keep) return;
  try {
    globalThis.localStorage?.setItem(KEPT, language);
  } catch {
    // no storage: the choice lasts for this page
  }
}
