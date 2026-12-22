/**
 * The sample added on any day of the week, at any hour: nothing in it that says it has been lies ahead, the classes since
 * its Thursday have run, and the studio's rules hold on the rows that are there then.
 *
 * The rows are read as Adminium would write them (`resolveSample`), and compared with the ones the studio works out for the
 * same moment (`sampleRows`), so a row that says something at the wrong hour is seen from both sides.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { TABLES } from "../manifest/tables.ts";
import { TAKES_A_PLACE } from "../manifest/tables/bookings.ts";
import { instantIn } from "../i18n/format.ts";
import { buildSample, SAMPLE_ZONE, sampleRows } from "./sample.ts";
import { drawnMoment, isSettled, resolveSample, type ManifestTables, type ResolvedRow } from "./sample-sql.ts";
import { linked, type Rows } from "./worked.ts";

const manifest = JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "manifest.json"), "utf8")) as ManifestTables;
const bundle = buildSample();

const HOURS = ["00:20", "10:45", "18:20", "21:40"];
/** A Monday, and what is special about its week. */
const WEEKS: [string, string][] = [
  ["2026-12-14", "an ordinary week"],
  ["2026-11-30", "a change of month"],
  ["2026-12-28", "a change of year"],
  ["2027-03-22", "the clocks going forward"],
  ["2026-10-19", "the clocks going back"],
  ["2028-02-28", "a leap day"],
];
const NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const worked = new Map<string, Rows>();
const workedAt = (moment: string): Rows => {
  if (!worked.has(moment)) worked.set(moment, sampleRows(moment));
  return worked.get(moment)!;
};
const same = (a: unknown, b: unknown) => (typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 0.005 : (a ?? null) === (b ?? null));

/** What no row may say at that moment, and what the Today page would then show. */
function problems(now: number, date: string): string[] {
  const out: string[] = [];
  const at = resolveSample(bundle, manifest, now);
  const rows = (ref: string): ResolvedRow[] => at[ref] ?? [];
  const byId = (ref: string) => new Map(rows(ref).map((r) => [r["id"], r]));
  const time = (v: unknown) => Date.parse(String(v));
  const wrong = (ref: string, row: ResolvedRow, what: string) => out.push(`${ref} ${String(row["id"])}: ${what}`);

  // Adminium's answer and the studio's own are one.
  const drawn = workedAt(drawnMoment(now, bundle));
  for (const table of TABLES) {
    const said = drawn.get(table.ref) ?? [];
    const got = rows(table.ref);
    if (said.length !== got.length) { out.push(`${table.ref}: ${String(got.length)} rows, not ${String(said.length)}`); continue; }
    for (const c of table.columns) {
      if (isSettled(c) || c.role === "pk" || c.type === "timestamptz" || c.type === "date" || c.type === "fk" || ["code", "sequence", "format"].some((k) => c.rules?.[k] !== undefined)) continue;
      said.forEach((row, i) => { if (!String(row[c.ref]).startsWith("@") && linked(row[c.ref]) === null && !same(row[c.ref] ?? c.default, got[i]![c.ref])) wrong(table.ref, got[i]!, `${c.ref} is ${String(got[i]![c.ref])}, not ${String(row[c.ref])}`); });
    }
    for (const c of table.columns) if (c.type === "fk" && !isSettled(c)) said.forEach((row, i) => { if ((linked(row[c.ref]) === null) !== (got[i]![c.ref] === null)) wrong(table.ref, got[i]!, `${c.ref} is set on one side only`); });
  }

  // Nothing that has been lies ahead.
  const BEEN: Record<string, string[]> = {
    sessions: ["taught_at", "cancelled_at"], bookings: ["created_at", "booked_at", "came_at", "ended_at", "paid_at"], devices: ["last_seen_at"], waiting_list: ["joined_at", "offered_at", "lapsed_at"],
    strikes: ["created_at"], fees: ["created_at", "asked_at", "paid_at", "waived_at"], payments: ["created_at", "paid_at"], orders: ["created_at", "paid_at"], memberships: ["joined_at"],
    membership_periods: ["created_at"], notes: ["created_at"], withdrawals: ["received_at", "refunded_at"], money_events: ["created_at"], owed: ["created_at"], rule_signatures: ["signed_at"], people: ["created_at"],
  };
  for (const [ref, columns] of Object.entries(BEEN)) for (const row of rows(ref)) for (const c of columns) if (row[c] !== null && row[c] !== undefined && time(row[c]) > now) wrong(ref, row, `${c} lies ahead`);
  for (const d of rows("devices")) if (now - time(d["last_seen_at"]) > 3_600_000) wrong("devices", d, "not seen for an hour");

  // A class ahead is planned; one that is over has run.
  const drawnNow = drawnMoment(now, bundle);
  for (const s of rows("sessions")) {
    if (s["state"] === "cancelled") continue;
    if (time(s["ends_at"]) > now && s["state"] !== "planned") wrong("sessions", s, `${String(s["state"])}, and it isn't over`);
    // One class of the Thursday morning is marked as taught in the afternoon.
    if (time(s["ends_at"]) <= now && s["state"] === "planned" && !(drawnNow.startsWith("2026-10-15") && drawnNow < "2026-10-15 16:00")) wrong("sessions", s, "over, and still planned");
    if (s["state"] === "settled" && time(s["settles_at"]) > now) wrong("sessions", s, "settled too early");
  }
  // Whoever is booked is still to come; whoever came, came to a class that has begun, or were let in just before it, or by hand until it is settled.
  const sessions = byId("sessions");
  const seats = new Map<unknown, { heads: number; spots: Set<unknown> }>();
  const once = new Set<string>();
  for (const b of rows("bookings")) {
    const s = sessions.get(b["session_id"])!;
    const starts = time(s["starts_at"]);
    if (b["state"] === "booked" && starts <= now) wrong("bookings", b, "booked, and the class has begun");
    if (["attended", "no_show"].includes(String(b["state"])) && starts > now + 30 * 60_000) wrong("bookings", b, `${String(b["state"])}, and the class is ahead`);
    if (b["state"] === "attended" && (b["came_at"] === null || time(b["came_at"]) < starts - 45 * 60_000 || time(b["came_at"]) > time(s["settles_at"]))) wrong("bookings", b, "came at another hour than the class");
    if (time(b["booked_at"]) > starts) wrong("bookings", b, "booked after the class began");
    if (!TAKES_A_PLACE.includes(String(b["state"]))) continue;
    const seat = seats.get(s["id"]) ?? { heads: 0, spots: new Set() };
    seats.set(s["id"], seat);
    seat.heads += 1;
    if (seat.heads > Number(s["places"])) wrong("sessions", s, "more people than places");
    if (b["spot_id"] !== null && seat.spots.has(b["spot_id"])) wrong("bookings", b, "a spot taken twice");
    seat.spots.add(b["spot_id"]);
    const key = `${String(b["person_id"])}/${String(s["id"])}`;
    if (once.has(key)) wrong("bookings", b, "the same person twice in a class");
    once.add(key);
  }
  for (const w of rows("waiting_list")) if (["waiting", "offered"].includes(String(w["state"])) && time(sessions.get(w["session_id"])!["starts_at"]) - 2 * 3_600_000 <= now) wrong("waiting_list", w, "waits on a list that has closed");
  for (const f of rows("fees")) if (f["state"] === "waiting" && time(f["waive_until"]) <= now) wrong("fees", f, "waits past its hour");
  for (const m of rows("memberships")) if (m["state"] === "active" && m["renews_at"] !== null && time(m["renews_at"]) <= now) wrong("memberships", m, "should have renewed");

  // The day it is added on has classes, with people in them.
  const today = rows("sessions").filter((s) => s["state"] !== "cancelled" && new Intl.DateTimeFormat("en-CA", { timeZone: SAMPLE_ZONE }).format(time(s["starts_at"])) === date);
  if (today.length < 3) out.push(`only ${String(today.length)} classes today`);
  const empty = today.filter((s) => (seats.get(s["id"])?.heads ?? 0) === 0);
  if (empty.length > 0) out.push(`nobody in ${String(empty.length)} of today's classes`);
  return out;
}

describe.each(WEEKS)("the sample added in the week of %s, %s", (monday) => {
  it.each(NAMES.map((name, i) => [name, addDays(monday, i)] as const))("on %s", (_name, date) => {
    for (const hour of HOURS) expect(problems(Date.parse(instantIn(date, hour, SAMPLE_ZONE)), date).slice(0, 12), `${date} ${hour}`).toEqual([]);
  }, 60_000);
});

it("is counted from the Sunday nearest to the day it is added on: its today is the Thursday before, or that day", () => {
  const drawn = NAMES.map((_, i) => drawnMoment(Date.parse(instantIn(addDays("2026-12-28", i), "12:00", SAMPLE_ZONE)), bundle).slice(0, 10));
  expect(drawn).toEqual(["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-15", "2026-10-16", "2026-10-17", "2026-10-18"]);
});
