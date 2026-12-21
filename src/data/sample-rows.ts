/**
 * The sample's rows as Adminium's reads answer them: a row's id where the file has a label, instants where it has the
 * time on the studio's wall. Both sides' sample sources start from these.
 */
import { instantIn } from "../i18n/format.ts";
import { TABLES } from "../manifest/tables.ts";
import type { Row } from "./rows.ts";
import { SAMPLE_ZONE, sampleRows } from "./sample.ts";
import { linked, type Cell, type Rows } from "./worked.ts";

const at = (moment: string): string => instantIn(moment.slice(0, 10), moment.slice(11, 16), SAMPLE_ZONE);
const idIn = (label: string): string => label.slice(label.indexOf(":") + 1);

/** The worked-out sample, made once: every reader gets rows of its own. */
let worked: Rows | null = null;

export function wireRows(): Map<string, Row[]> {
  const out = new Map<string, Row[]>();
  for (const [ref, rows] of (worked ??= sampleRows())) {
    const kind = new Map(TABLES.find((t) => t.ref === ref)!.columns.map((c) => [c.ref, c.type]));
    out.set(
      ref,
      rows.map((row, i) => {
        const r: Row = { id: row["@label"] === undefined ? `${ref}-${String(i + 1)}` : idIn(row["@label"]) };
        for (const [k, cell] of Object.entries(row) as [string, Cell][]) {
          if (k === "@label") continue;
          const to = linked(cell);
          r[k] = to !== null ? idIn(to) : kind.get(k) === "timestamptz" && typeof cell === "string" ? at(cell) : cell;
        }
        return r;
      }),
    );
  }
  return out;
}
