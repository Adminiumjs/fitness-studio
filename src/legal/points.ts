/**
 * What the law or the tax office may ask of a studio in its own country, and what the app chose: `points.json`, one line
 * for each, in the eight languages. NO LAWYER OR TAX ADVISER HAS READ THEM, and the page that lists them says so. The
 * manifest carries them (`points`), and Adminium shows them, keeps who checked which, and opens one again when it changes.
 *
 * `key` is never used again for another matter, and `rev` goes up when a point's words or the app's choice change. `where`
 * says what the point is about: `legal:<kind>` one of the studio's own legal texts, `words:<part>:<key>` words of the app
 * (`customer` is the member's side), `email:<template>` an e-mail, `setting:<table>.<column>` something the studio sets.
 */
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
/** As the manifest says them: with the app's public repository, and the setting that names the studio's country. */
export const POINTS_BLOCK = FILE;
export const POINTS = FILE.list as Point[];
