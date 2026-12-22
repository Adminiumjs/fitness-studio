/**
 * What the website's demo card offers for Fitness Studio, and its words. `vite.config.ts` writes `demo.json` from it in the
 * demo build (the kit's emitter: a label missing in one of the eight languages stops the build); `bridge.ts` answers to
 * its ids.
 *
 *   A member cancels          Lena's or the desk's shortcut: the waiting list books her onto the freed reformer
 *   Hold up Lena's pass       the tablet's shortcut, a quarter of an hour before her class
 *   Mark as taught            Anna's shortcut; then the clock step, after which her pay line is there
 *   Ottensen, Winterhude      the location
 *   Book Kids Dance           Jana's shortcut: the booking sheet for Paula
 *
 * A label that names a time, a class or a number of hours is filled from the sample, in each language's own form.
 *
 * Demo build only (the config reads it too, so nothing here may touch the page).
 */
import studio from "../data/studio.json" with { type: "json" };
import { SAMPLE_MOMENT, SAMPLE_ZONE } from "../data/sample.ts";
import { formatFor, instantIn } from "../i18n/format.ts";
import { DEMO_WORDS } from "./words.ts";

export const DEMO_DIR = "fitness-studio";

const full = studio.sessions.find((s) => s.id === studio.waitingList.find((w) => w.person === "lena" && w.state === "waiting")?.session)!;
const over = studio.sessions.find((s) => s.instructor === "anna" && s.state === "planned" && `${s.date} ${s.end}` <= studio.clock)!;
const paula = studio.people.find((p) => p.id === "paula")!;
const dance = studio.classTypes.find((c) => c.id === studio.sessions.find((s) => s.id === studio.bookings.find((b) => b.person === paula.id && b.state === "booked")?.session)?.classType)!;
const startOf = (s: { date: string; start: string }) => instantIn(s.date, s.start, SAMPLE_ZONE);

/** The labels in the eight languages, filled; the places' names are the studio's own in each. */
export const CARD_MESSAGES: Record<string, Record<string, string>> = Object.fromEntries(
  Object.entries(DEMO_WORDS).map(([locale, words]) => {
    const f = formatFor(locale, SAMPLE_ZONE, studio.studio.currency);
    const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, name: string) => values[name] ?? "");
    return [
      locale,
      {
        ...words,
        "demo.note": fill(words["demo.note"], { studio: studio.studio.name }),
        "demo.move.cancel": fill(words["demo.move.cancel"], { time: f.time(startOf(full)) }),
        "demo.move.taught": fill(words["demo.move.taught"], { time: f.time(startOf(over)) }),
        "demo.move.kids": fill(words["demo.move.kids"], { class: dance.name, child: paula.name.split(" ")[0]! }),
        "demo.clock.later": fill(words["demo.clock.later"], { hours: String(studio.studio.payoutSettleHours) }),
        "demo.clock.reset": fill(words["demo.clock.reset"], { when: f.when(new Date(SAMPLE_MOMENT).toISOString()) }),
        ...Object.fromEntries(studio.locations.map((l) => [`demo.place.${l.id}`, l.name])),
      },
    ];
  }),
);

export const DEMO_CARD = {
  appKey: "fitness",
  dir: DEMO_DIR,
  frames: ["desktop", "tablet", "phone"] as ("desktop" | "tablet" | "phone")[],
  note: { labelKey: "demo.note" },
  screens: [
    {
      id: "lena", view: "classes", icon: "smartphone", side: "customer" as const, labelKey: "demo.screen.lena",
      shortcuts: [{ id: "cancel", icon: "calendar-x", labelKey: "demo.move.cancel" }, { id: "pass", icon: "qr-code", labelKey: "demo.move.pass" }],
    },
    { id: "jana", view: "timetable", icon: "users-round", side: "customer" as const, labelKey: "demo.screen.jana", shortcuts: [{ id: "kids", icon: "calendar-plus", labelKey: "demo.move.kids" }] },
    { id: "desk", view: "session", icon: "clipboard-list", side: "staff" as const, labelKey: "demo.screen.desk", shortcuts: [{ id: "cancel-desk", icon: "calendar-x", labelKey: "demo.move.cancel" }] },
    { id: "kiosk", view: "kiosk", icon: "scan-line", side: "staff" as const, labelKey: "demo.screen.kiosk", shortcuts: [{ id: "scan", icon: "qr-code", labelKey: "demo.move.scan" }] },
    { id: "anna", view: "today", icon: "id-card", side: "staff" as const, labelKey: "demo.screen.anna", shortcuts: [{ id: "taught", icon: "check", labelKey: "demo.move.taught" }] },
    { id: "today", view: "today", icon: "house", side: "staff" as const, labelKey: "demo.screen.today" },
  ],
  modes: [{ id: "place", options: studio.locations.map((l) => ({ id: l.id, labelKey: `demo.place.${l.id}` })) }],
  clock: { advance: [{ id: "later", icon: "clock", labelKey: "demo.clock.later" }], reset: { labelKey: "demo.clock.reset" } },
};

export type ScreenId = "lena" | "jana" | "desk" | "kiosk" | "anna" | "today";
