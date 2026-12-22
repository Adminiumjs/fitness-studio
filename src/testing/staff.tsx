/** The staff side in a test: one person of the sample studio, at one screen. */
import { StaffApp } from "../app/StaffApp.tsx";
import { placesOf } from "../staff/facts.ts";
import type { StaffPort } from "../staff/port.ts";
import { sampleStaff, type SampleOptions } from "../staff/sample.ts";
import { staff } from "../staff/state.ts";
import { instantIn } from "../i18n/format.ts";
import { SAMPLE_ZONE } from "../data/sample.ts";
import type { StaffView } from "../surface-nav.ts";
import { draw } from "./render.tsx";

/** "2026-10-15T17:05" on the studio's wall, in milliseconds. */
export const wall = (moment: string): number => Date.parse(instantIn(moment.slice(0, 10), moment.slice(11, 16), SAMPLE_ZONE));

export async function openStaff(view: StaffView, as: string, options: Omit<SampleOptions, "now"> & { now?: string; rest?: string; place?: string | null; locale?: string } = {}): Promise<{ page: HTMLElement; port: StaffPort }> {
  const { now, rest, place, locale, ...more } = options;
  const port = sampleStaff(as, { ...more, ...(now === undefined ? {} : { now: wall(now) }) });
  const places = (more.offline ?? false) !== false || as.startsWith("kiosk") ? [] : await placesOf(port);
  staff.set({ port, view, rest: rest ?? null, studio: "Hafenlicht Studio", places, place: place !== undefined ? place : places.length > 1 ? null : (places[0]?.id ?? null), toast: null, version: staff.get().version + 1 });
  return { page: await draw(<StaffApp />, locale), port };
}
