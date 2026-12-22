/**
 * What the law or the tax office may ask of a studio in its own country, and what the app chose: `points.json`, one line
 * for each, in the eight languages. NO LAWYER OR TAX ADVISER HAS READ THEM, and the page that lists them says so.
 *
 * The file has the shape Adminium's own manifest will take (`points`). `key` is never used again for another matter, and
 * `rev` goes up when a point's words or the app's choice change. `where` says what the point is about: `legal:<kind>` one
 * of the studio's own legal texts, `words:<part>:<key>` words of the app (`customer` is the member's side),
 * `email:<template>` an e-mail, `setting:<table>.<column>` something the studio sets.
 */
import { isEuCountry } from "@adminiumjs/legal-kit";

import { version } from "../../package.json";
import type { Language } from "../i18n/locale.ts";
import FILE from "./points.json" with { type: "json" };

export interface Point {
  key: string;
  ask: "lawyer" | "tax";
  /** Two-letter codes, or `EU` for its members; absent: every country. */
  countries?: string[];
  title: Record<Language, string>;
  does: Record<Language, string>;
  why: Record<Language, string>;
  choice: Record<Language, string>;
  where?: string[];
  rev: number;
}
export const POINTS = FILE.list as Point[];

const OF_PROFILE: Record<string, string> = { de: "DE", uk: "GB", us: "US" };
/** The studio's country: as it is written in its settings, else the one its pages' law belongs to, else none. */
export function countryOf(written: string, profile: string): string | null {
  const code = written.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(code)) return code === "UK" ? "GB" : code;
  return OF_PROFILE[profile] ?? null;
}

/** The points a studio sees: its own country's first, then those for every country. Another country's are not its own. */
export const pointsFor = (country: string | null): { here: Point[]; everywhere: Point[] } => ({
  here: country === null ? [] : POINTS.filter((p) => p.countries?.some((c) => c === country || (c === "EU" && isEuCountry(country))) === true),
  everywhere: POINTS.filter((p) => p.countries === undefined),
});

/** A new public issue with the app, its version, the point and the language filled in, and nothing of the studio. Whoever opens it sends it. */
export function issueFor(point: Point, language: Language, words: { mine: string; note: string }): string {
  const body = ["App: Fitness Studio", `Version: ${version}`, `Point: ${point.key} (${String(point.rev)})`, `Language: ${language}`, "", `> ${point.choice[language]}`, "", words.mine, "", "", words.note];
  return `${FILE.repository}/issues/new?${new URLSearchParams({ title: `Point to check: ${point.title["en-US"]}`, body: body.join("\n") }).toString()}`;
}
