/**
 * The studio's figures, counted from its rows as this person may read them: counts and shares, nobody by name. A group of
 * one to four is never written as a number (`small`), so nobody is found by being the only one.
 */
import { idOf, num, str, yes, type Row } from "../data/rows.ts";
import { addDays, instantIn, mondayOf } from "../i18n/format.ts";
import { isoWeek } from "../lib/week.ts";
import { houseOf, klassOf, lapsedOf, rowsFor, todayOf, type House, type Klass } from "./facts.ts";
import type { StaffPort } from "./port.ts";

export const FEW = 5;
/** Whether a count may be written as it is. Nobody at all is nobody's secret. */
export const small = (n: number): boolean => n > 0 && n < FEW;

export const PRODUCTS = ["membership", "pack", "intro", "gift", "single", "private", "fee", "pause", "owed"] as const;
export type Product = (typeof PRODUCTS)[number];
interface Paid { product: Product; place: string; at: string; amount: number }
/** Money that went back, or came back again, on its own day. */
interface Moved { place: string; at: string; amount: number; dispute: boolean; product: Product }
interface Sold { person: string; place: string; at: string; intro: boolean }

export interface Records {
  house: House;
  /** The first day counted: the first of last month. */
  from: string;
  today: string;
  classes: Klass[];
  slots: Row[];
  memberships: Row[];
  paid: Paid[];
  moved: Moved[];
  packs: Sold[];
  joined: { person: string; at: string }[];
  missed: { place: string; state: string }[];
  lapsed: Row[];
}

const monthBack = (month: string, n: number): string => { const [y, m] = month.split("-").map(Number) as [number, number]; return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7); };

export async function recordsOf(port: StaffPort): Promise<Records> {
  const today = todayOf(port);
  const from = `${monthBack(today.slice(0, 7), 1)}-01`;
  const since = instantIn(from, "00:00", port.zone());
  const month = instantIn(`${today.slice(0, 7)}-01`, "00:00", port.zone());
  const [house, sessions, slots, memberships, payments, events, orders, products, missed, visits, people] = await Promise.all([
    houseOf(port), port.rows("sessions", { where: [{ column: "starts_at", op: "gte", value: since }, { column: "state", op: "in", value: ["taught", "settled"] }] }), port.rows("timetable_slots"), port.rows("memberships"),
    port.rows("payments", { where: [{ column: "paid_at", op: "gte", value: since }] }), port.rows("money_events", { where: [{ column: "at", op: "gte", value: since }] }),
    port.rows("orders", { where: [{ column: "created_at", op: "gte", value: since }] }), port.rows("pack_products"), port.rows("bookings", { where: [{ column: "state", op: "in", value: ["no_show", "late_cancelled"] }, { column: "starts_at", op: "gte", value: month }] }), port.desk.lastVisits(), port.rows("people"),
  ]);
  // What a refund gives back may have been paid before the first day counted.
  const known = new Set(payments.map((p) => String(p["id"])));
  const older = await rowsFor(port, "payments", "id", [...new Set(events.map((e) => idOf(e["payment_id"])).filter((x): x is string => x !== null && !known.has(x)))]);
  const all = [...payments, ...older];
  const [lines, booked] = await Promise.all([
    rowsFor(port, "order_lines", "order_id", [...new Set([...orders.map((o) => String(o["id"])), ...all.map((p) => idOf(p["order_id"])).filter((x): x is string => x !== null)])]),
    rowsFor(port, "bookings", "id", all.map((p) => idOf(p["booking_id"])).filter((x): x is string => x !== null)),
  ]);
  const kinds = new Map((await rowsFor(port, "sessions", "id", [...new Set(booked.map((b) => String(b["session_id"])))])).map((s) => [String(s["id"]), str(s["kind"])]));
  const isPrivate = new Set(booked.filter((b) => kinds.get(String(b["session_id"])) === "private").map((b) => String(b["id"])));
  const intro = new Set(products.filter((p) => yes(p["intro"])).map((p) => String(p["id"])));
  const lineOf = new Map(lines.map((l) => [String(l["order_id"]), l]));
  const productOf = (p: Row): Product => {
    const order = idOf(p["order_id"]);
    if (order !== null) { const l = lineOf.get(order); return l?.["kind"] === "gift_card" ? "gift" : intro.has(String(l?.["pack_product_id"])) ? "intro" : "pack"; }
    const booking = idOf(p["booking_id"]);
    if (booking !== null) return isPrivate.has(booking) ? "private" : "single";
    return idOf(p["fee_id"]) !== null ? "fee" : idOf(p["pause_id"]) !== null ? "pause" : idOf(p["owed_id"]) !== null ? "owed" : "membership";
  };
  const byId = new Map(all.map((p) => [String(p["id"]), p]));
  // A dispute takes the money when it is opened and gives it back when it is won: lost, it is not taken twice.
  const opened = new Set(events.filter((e) => e["kind"] === "dispute_opened").map((e) => String(e["payment_id"])));
  return {
    house, from, today, slots, memberships, lapsed: lapsedOf(port, visits, people),
    classes: sessions.map(klassOf),
    paid: payments.filter((p) => !yes(p["voided"])).map((p) => ({ product: productOf(p), place: String(p["location_id"]), at: String(p["paid_at"]), amount: num(p["amount"]) ?? 0 })),
    moved: events.filter((e) => e["kind"] !== "dispute_lost" || !opened.has(String(e["payment_id"]))).map((e) => {
      const p = byId.get(String(e["payment_id"]));
      const back = e["kind"] === "refund_undone" || e["kind"] === "dispute_won";
      return { place: String(e["location_id"] ?? p?.["location_id"]), at: String(e["at"]), amount: (back ? 1 : -1) * (num(e["amount"]) ?? 0), dispute: String(e["kind"]).startsWith("dispute"), product: p === undefined ? "membership" : productOf(p) };
    }),
    packs: orders.filter((o) => ["paid", "withdrawn", "refunded"].includes(String(o["state"]))).map((o) => ({ person: String(o["person_id"]), place: String(o["location_id"]), at: String(o["paid_at"] ?? o["created_at"]), intro: intro.has(String(lineOf.get(String(o["id"]))?.["pack_product_id"])) })),
    joined: memberships.filter((m) => m["status"] !== "pending").map((m) => ({ person: String(m["person_id"]), at: String(m["joined_at"]) })),
    missed: missed.filter((b) => !yes(b["excused"]) && !yes(b["refilled"])).map((b) => ({ place: String(b["location_id"]), state: String(b["state"]) })),
  };
}

export interface Fill { id: string; name: string; share: number }
export interface Cell { title: string; share: number | null }
export interface Grid { id: string; name: string; starts: string[]; cells: Map<string, Cell> }
export interface Figures {
  /** Newest last; the last one is still running. */
  weeks: { week: number; monday: string; heads: Map<string, number>; total: number }[];
  fill: Fill[];
  grids: Grid[];
  intro: { sold: number; converted: number; byPlace: { place: string; sold: number; converted: number }[] };
  retention: { month: string; active: number; fresh: number; ended: number; lapsed: number | null }[];
  missed: { noShow: number; late: number };
  failed: { came: number; amount: number; late: number };
  months: [string, string];
  money: { product: Product; amounts: [number, number] }[];
  total: [number, number];
  byPlace: { place: string; amounts: [number, number] }[];
}
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const share = (cs: Klass[]): number => Math.round((100 * cs.reduce((n, c) => n + c.heads, 0)) / Math.max(1, cs.reduce((n, c) => n + c.places, 0)));

/** The figures of one location, or of every one this person reads. */
export function figuresOf(r: Records, place: string | null, dayOf: (moment: string) => string): Figures {
  const at = (x: unknown) => place === null || String(x) === place;
  const classes = r.classes.filter((c) => at(c.placeId) && c.kind !== "private");
  const places = [...r.house.places.keys()].filter(at);
  const thisMonth = r.today.slice(0, 7);
  const months: [string, string] = [monthBack(thisMonth, 1), thisMonth];

  const weeks: Figures["weeks"] = [];
  for (let monday = mondayOf(r.from); monday <= r.today; monday = addDays(monday, 7)) {
    const heads = new Map<string, number>();
    for (const c of r.classes) if (at(c.placeId) && mondayOf(dayOf(c.startsAt)) === monday) heads.set(c.placeId, (heads.get(c.placeId) ?? 0) + c.heads);
    weeks.push({ week: isoWeek(monday), monday, heads, total: [...heads.values()].reduce((n, x) => n + x, 0) });
  }

  const fill = [...r.house.types.entries()].flatMap(([id, t]): Fill[] => { const cs = classes.filter((c) => c.typeId === id); return cs.length === 0 ? [] : [{ id, name: str(t["name"]) ?? "", share: share(cs) }]; });
  const grids = [...r.house.rooms.entries()].filter(([, room]) => at(room["location_id"])).flatMap(([id, room]): Grid[] => {
    const slots = r.slots.filter((s) => String(s["room_id"]) === id && yes(s["active"]) && (str(s["until_on"]) === null || String(s["until_on"]).slice(0, 10) >= r.today));
    if (slots.length === 0) return [];
    const cells = new Map(slots.map((s): [string, Cell] => { const cs = classes.filter((c) => c.slotId === String(s["id"])); return [`${String(s["weekday"])} ${String(s["starts"]).slice(0, 5)}`, { title: str(r.house.types.get(String(s["class_type_id"]))?.["name"]) ?? "", share: cs.length === 0 ? null : share(cs) }]; }));
    return [{ id, name: `${str(r.house.places.get(String(room["location_id"]))?.["name"]) ?? ""} · ${str(room["name"]) ?? ""}`, starts: [...new Set(slots.map((s) => String(s["starts"]).slice(0, 5)))].sort(), cells }];
  });

  const intros = r.packs.filter((p) => p.intro && at(p.place));
  const went = (p: Sold) => r.packs.some((x) => !x.intro && x.person === p.person && x.at > p.at) || r.joined.some((x) => x.person === p.person && x.at > p.at);
  const ofIntros = (rows: Sold[]) => ({ sold: rows.length, converted: rows.filter(went).length });

  const mine = r.memberships.filter((m) => at(m["location_id"]) && m["status"] !== "pending").map((m) => ({ start: dayOf(String(m["starts_at"] ?? m["joined_at"])), over: ["ended", "lapsed"].includes(String(m["status"])) ? (str(m["paid_through"])?.slice(0, 10) ?? null) : null, gone: ["ended", "lapsed"].includes(String(m["status"])) }));
  const retention = [3, 2, 1, 0].map((n) => {
    const month = monthBack(thisMonth, n);
    const end = n === 0 ? r.today : addDays(`${monthBack(thisMonth, n - 1)}-01`, -1);
    return { month, active: mine.filter((m) => m.start <= end && (!m.gone || (m.over !== null && m.over >= end))).length, fresh: mine.filter((m) => m.start.startsWith(month) && m.start <= r.today).length, ended: mine.filter((m) => m.over?.startsWith(month) === true && m.over <= r.today).length, lapsed: n === 0 ? r.lapsed.filter((p) => at(p["home_location_id"])).length : null };
  });

  const sums = (rows: { at: string; amount: number }[]): [number, number] => months.map((m) => cents(rows.filter((x) => dayOf(x.at).startsWith(m)).reduce((n, x) => n + x.amount, 0))) as [number, number];
  const money = [...r.paid, ...r.moved].filter((x) => at(x.place));
  const came = r.moved.filter((x) => x.dispute && x.amount < 0 && at(x.place) && dayOf(x.at).startsWith(thisMonth));
  const missed = r.missed.filter((b) => at(b.place));
  return {
    weeks, fill, grids, retention, months,
    intro: { ...ofIntros(intros), byPlace: places.map((p) => ({ place: p, ...ofIntros(intros.filter((x) => x.place === p)) })) },
    missed: { noShow: missed.filter((b) => b.state === "no_show").length, late: missed.filter((b) => b.state === "late_cancelled").length },
    failed: { came: came.length, amount: cents(-came.reduce((n, x) => n + x.amount, 0)), late: r.memberships.filter((m) => m["status"] === "past_due" && at(m["location_id"])).length },
    money: PRODUCTS.map((product) => ({ product, amounts: sums(money.filter((x) => x.product === product)) })).filter((x) => x.amounts.some((n) => n !== 0)),
    total: sums(money), byPlace: places.map((p) => ({ place: p, amounts: sums(money.filter((x) => x.place === p)) })),
  };
}

/** One cell of a file a spreadsheet opens: quoted, and never read as a formula. */
export const csvCell = (v: string | number): string => {
  const text = typeof v === "number" ? String(v) : /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
export const csvOf = (rows: (string | number)[][]): string => rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
