/** One language's words, fetched when a page first speaks it: a phone loads one language, not eight. A word somebody changed on the server lies over the app's own. */
import { addWords, hasWords } from "./index.tsx";
import type { Language } from "./locale.ts";
import { changedWords } from "./served.ts";

const FILES = import.meta.glob<Record<string, string>>("../../translations/{shared,customer,staff}/*.json", { import: "default" });

export async function loadWords(language: Language): Promise<void> {
  if (hasWords(language)) return;
  // The English is in the page already; what is asked for it are the changes.
  const own = language === "en-US" ? [] : Object.entries(FILES).filter(([path]) => path.endsWith(`/${language}.json`)).map(([, read]) => read());
  const [changed, ...parts] = await Promise.all([changedWords(language), ...own]);
  addWords(language, Object.assign({}, ...parts, changed) as Record<string, string>);
}
