/** The rows the staff screens share, read into what they draw: the studio with its places and people who teach, a class, a booking. */
import { idOf, num, str, yes, type Row } from "../data/rows.ts";
import { addDays, dayIn, instantIn } from "../i18n/format.ts";
import type { StaffPort } from "./port.ts";
import { staff } from "./state.ts";

export interface House {
  settings: Row;
  places: Map<string, Row>;
  rooms: Map<string, Row>;
  types: Map<string, Row>;
  teachers: Map<string, Row>;
}
const byId = (rows: Row[]): Map<string, Row> => new Map(rows.map((r) => [String(r["id"]), r]));
const inOrder = (rows: Row[]) => [...rows].sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0));

/** What Adminium goes by while a studio has no row of settings yet: each column's own default, as the manifest has it. */
export const BEFORE_SETTINGS: Row = {
  look: "tempo", currency: "EUR", vat_rate: 0, legal_profile: "other", consent_age: 16, age_of_majority: 18, opening: "weekly", open_days: 14, release_day: "sun", members_earlier_hours: 0, weeks_ahead: 4,
  cancel_hours: 12, hold_minutes: 30, pass_minutes: 60, no_show_minutes: 10, reminder_hours: 24, follow_up_on: false, list_cutoff_hours: 2, claim_minutes: 30, promoted_free_minutes: 60, strikes_count: 3,
  strikes_days: 30, strikes_block_days: 7, fee_on: false, fee_amount: 0, fee_waive_hours: 24, fee_applies: 0, hand_bank: true, hand_till: false, hand_terminal: false, settle_hours: 48, kiosk_on: false,
  keep_signed_in_days: 30, idle_days: 7,
};
const kept = new WeakMap<StaffPort, { version: number; house: Promise<House> }>();
/** Asked once a page until something is written. */
export function houseOf(port: StaffPort): Promise<House> {
  const version = staff.get().version;
  const had = kept.get(port);
  if (had?.version === version) return had.house;
  const house = Promise.all([port.rows("settings"), port.rows("locations"), port.rows("rooms"), port.rows("class_types"), port.rows("instructors")]).then(([settings, places, rooms, types, teachers]) => ({
    settings: settings[0] ?? BEFORE_SETTINGS, places: byId(inOrder(places)), rooms: byId(inOrder(rooms)), types: byId(inOrder(types)), teachers: byId(inOrder(teachers)),
  }));
  kept.set(port, { version, house });
  house.catch(() => kept.delete(port));
  return house;
}
export const nameIn = (rows: Map<string, Row>, id: string | null): string => str(id === null ? null : rows.get(id)?.["name"]) ?? "";
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? "";
export const setting = (house: House, column: string): number => num(house.settings[column]) ?? 0;

export interface Klass {
  id: string;
  title: string;
  kind: string;
  level: string | null;
  typeId: string;
  placeId: string;
  roomId: string;
  teacherId: string | null;
  usualId: string | null;
  sub: boolean;
  slotId: string | null;
  startsAt: string;
  endsAt: string;
  places: number;
  online: number;
  booked: number;
  came: number;
  waiting: number;
  heads: number;
  counted: number | null;
  state: "planned" | "taught" | "settled" | "cancelled";
  cancelUntil: string | null;
  listCutoffAt: string | null;
  opensAt: string | null;
  listOn: boolean;
  price: number | null;
  settlesAt: string | null;
  takenBack: { by: string | null; at: string | null };
  note: string | null;
  byHand: ("time" | "room" | "places")[];
  payMissing: boolean;
  /** Only for the owner, and an instructor's own. */
  pay: number | null;
  row: Row;
}
export function klassOf(r: Row): Klass {
  const state = String(r["state"]);
  return {
    id: String(r["id"]), title: str(r["title"]) ?? "", kind: str(r["kind"]) ?? "class", level: str(r["level"]), typeId: String(r["class_type_id"]), placeId: String(r["location_id"]), roomId: String(r["room_id"]),
    teacherId: idOf(r["instructor_id"]), usualId: idOf(r["usual_instructor_id"]), sub: num(r["substitute"]) === 1, slotId: idOf(r["slot_id"]), startsAt: String(r["starts_at"]), endsAt: String(r["ends_at"]),
    places: num(r["places"]) ?? 0, online: num(r["online_places"]) ?? num(r["places"]) ?? 0, booked: num(r["booked"]) ?? 0, came: num(r["came"]) ?? 0, waiting: num(r["waiting"]) ?? 0, heads: num(r["heads"]) ?? 0, counted: num(r["heads_counted"]),
    state: state === "taught" || state === "settled" || state === "cancelled" ? state : "planned",
    cancelUntil: str(r["cancel_until"]), listCutoffAt: str(r["list_cutoff_at"]), opensAt: str(r["opens_at"]), listOn: yes(r["list_on"]), price: num(r["drop_in_price"]), settlesAt: str(r["settles_at"]),
    takenBack: { by: str(r["cancelled_by"]), at: str(r["cancelled_at"]) }, note: str(r["change_note"]),
    byHand: ([["time_by_hand", "time"], ["room_by_hand", "room"], ["places_by_hand", "places"]] as const).filter(([c]) => yes(r[c])).map(([, w]) => w),
    payMissing: num(r["pay_missing"]) === 1, pay: num(r["pay"]), row: r,
  };
}
export const early = (a: Klass, b: Klass): number => a.startsAt.localeCompare(b.startsAt) || a.placeId.localeCompare(b.placeId);

export const todayOf = (port: StaffPort): string => dayIn(new Date(port.now()).toISOString(), port.zone());
export const isPast = (port: StaffPort, moment: string | null): boolean => moment !== null && Date.parse(moment) <= port.now();
/** The classes from one day to another, the last not in it. */
export async function classesFrom(port: StaffPort, from: string, until: string): Promise<Klass[]> {
  const rows = await port.rows("sessions", { where: [{ column: "starts_at", op: "gte", value: instantIn(from, "00:00", port.zone()) }, { column: "starts_at", op: "lt", value: instantIn(until, "00:00", port.zone()) }] });
  return rows.map(klassOf).sort(early);
}
export const classesOn = (port: StaffPort, day: string): Promise<Klass[]> => classesFrom(port, day, addDays(day, 1));

/** The states in which a booking takes a place of its class. */
export const TAKES = ["held", "booked", "attended", "no_show"];
export const rowsFor = (port: StaffPort, table: string, column: string, ids: readonly string[], more: { column: string; op: "eq" | "in" | "gte"; value: unknown }[] = []): Promise<Row[]> =>
  ids.length === 0 ? Promise.resolve([]) : port.rows(table, { where: [{ column, op: "in", value: [...ids] }, ...more] });

/** Who has not signed the house rules that hold now, of these people. Null when the caller may not read signatures. */
export async function unsignedOf(port: StaffPort, people: readonly string[]): Promise<{ version: number; missing: Set<string> } | null> {
  if (!port.me().can("rule_signatures", "read") || !port.me().can("house_rules", "read")) return null;
  const [current] = await port.rows("house_rules", { where: [{ column: "state", op: "eq", value: "current" }] });
  if (current === undefined) return null;
  const signed = new Set((await rowsFor(port, "rule_signatures", "person_id", people, [{ column: "rules_id", op: "eq", value: current["id"] }])).map((r) => String(r["person_id"])));
  return { version: num(current["version"]) ?? 1, missing: new Set(people.filter((p) => !signed.has(p))) };
}
export const plansByMembership = async (port: StaffPort, memberships: readonly string[]): Promise<Map<string, string>> => {
  if (!port.me().can("memberships", "read")) return new Map();
  const [rows, plans] = await Promise.all([rowsFor(port, "memberships", "id", memberships), port.rows("membership_plans")]);
  const name = new Map(plans.map((p) => [String(p["id"]), str(p["name"]) ?? ""]));
  return new Map(rows.map((m) => [String(m["id"]), name.get(String(m["plan_id"])) ?? ""]));
};
/** Nobody came to a class for this long: they may be drifting away. */
export const LAPSED_DAYS = 30;
/** Who came once and not in the last thirty days. */
export function lapsedOf(port: StaffPort, visits: Map<string, string>, people: readonly Row[]): Row[] {
  const limit = addDays(todayOf(port), -LAPSED_DAYS);
  return people.filter((p) => {
    const last = visits.get(String(p["id"]));
    return last !== undefined && dayIn(last, port.zone()) < limit;
  });
}

/**
 * The locations this person works at. Every location can be read by all staff, and who works where only by the owner: so a
 * manager's and a front desk's own are told by the weekly classes, the tablets and the classes they may read.
 */
export async function placesOf(port: StaffPort): Promise<{ id: string; name: string }[]> {
  const all = (await port.rows("locations")).sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0)).map((r) => ({ id: String(r["id"]), name: str(r["name"]) ?? "" }));
  const role = port.me().role;
  if (role !== "manager" && role !== "desk") return all;
  const soon = instantIn(addDays(todayOf(port), -7), "00:00", port.zone());
  const seen = await Promise.all([port.rows("timetable_slots"), port.rows("devices"), port.rows("sessions", { where: [{ column: "starts_at", op: "gte", value: soon }] })]);
  const own = new Set(seen.flat().map((r) => String(r["location_id"])));
  return own.size === 0 ? all : all.filter((p) => own.has(p.id));
}

/** A children's class in use that doesn't say for which ages it is: Adminium lets nobody book it online (one from before ages had to be said). */
export const lacksAges = (kind: Row): boolean => kind["kind"] === "kids" && yes(kind["active"]) && (num(kind["age_from"]) === null || num(kind["age_to"]) === null);
