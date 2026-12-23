/** The staff side in a test: one person of the sample studio, at one screen. */
import { StaffApp } from "../app/StaffApp.tsx";
import { placesOf } from "../staff/facts.ts";
import type { StaffPort } from "../staff/port.ts";
import { sampleStaff, type SampleOptions } from "../staff/sample.ts";
import { staff } from "../staff/state.ts";
import { instantIn } from "../i18n/format.ts";
import { SAMPLE_ZONE } from "../data/sample.ts";
import type { StaffView } from "../surface-nav.ts";
import { TABLES } from "../manifest/tables.ts";
import { draw } from "./render.tsx";

const AMOUNTS = new Map(TABLES.map((t) => [t.ref, t.columns.filter((c) => c.type === "money" || c.type === "decimal").map((c) => c.ref)]));
/** The same studio as PostgreSQL and MySQL hand it out: every amount is text there, with four places. */
export const asText = (port: StaffPort): StaffPort => ({ ...port, rows: async (table, query) => (await port.rows(table, query)).map((r) => ({ ...r, ...Object.fromEntries((AMOUNTS.get(table) ?? []).filter((c) => typeof r[c] === "number").map((c) => [c, (r[c] as number).toFixed(4)])) })) });

/** "2026-10-15T17:05" on the studio's wall, in milliseconds. */
export const wall = (moment: string): number => Date.parse(instantIn(moment.slice(0, 10), moment.slice(11, 16), SAMPLE_ZONE));

export async function openStaff(view: StaffView, as: string, options: Omit<SampleOptions, "now"> & { now?: string; rest?: string; place?: string | null; locale?: string; text?: boolean } = {}): Promise<{ page: HTMLElement; port: StaffPort }> {
  const { now, rest, place, locale, text, ...more } = options;
  const made = sampleStaff(as, { ...more, ...(now === undefined ? {} : { now: wall(now) }) });
  const port = text === true ? asText(made) : made;
  const places = (more.offline ?? false) !== false || as.startsWith("kiosk") ? [] : await placesOf(port);
  staff.set({ port, view, rest: rest ?? null, studio: "Hafenlicht Studio", places, place: place !== undefined ? place : places.length > 1 ? null : (places[0]?.id ?? null), toast: null, version: staff.get().version + 1 });
  return { page: await draw(<StaffApp />, locale), port };
}
