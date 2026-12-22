/**
 * The sample studio's answers at the desk's doors: who may be booked and with what, what a cancel gives back, who comes
 * off the list, whether a pass is good, what the timetable would do. It judges as Adminium does, over the same rows the
 * screens read, and keeps what is done while the page is open. Nothing is sent and nobody is charged.
 */
import { ageOn } from "../data/sample-world.ts";
import { placesIn } from "../data/rows.ts";
import { underAge } from "../lib/age.ts";
import { addMonths } from "../lib/months.ts";
import type { SheetRefusal, SheetWay } from "../data/answers.ts";
import { num, str, yes, type Row } from "../data/rows.ts";
import { EXTRA } from "../data/sample-extra.ts";
import studio from "../data/studio.json" with { type: "json" };
import { SAMPLE_ZONE } from "../data/sample.ts";
import { addDays, dayIn, instantIn, mondayOf } from "../i18n/format.ts";
import { DeskRefused, DoorWaits, STAFF_DOOR_IDS, type Booked, type DeskBooking, type DeskDoors, type DeskSheet, type Entry, type Fate, type HeldPack, type MemberAction, type MemberPanel, type Preview, type SeriousRequest, type StaffDoorId, type Verdict, type Who } from "./desk.ts";
import { SaveRefused, type Keeper } from "./keep.ts";
import type { StaffRole } from "./port.ts";
import extra from "./sample-extra.json" with { type: "json" };

const at = (moment: string): string => instantIn(moment.slice(0, 10), moment.slice(11, 16), SAMPLE_ZONE);
const dayOf = (moment: unknown): string => dayIn(String(moment), SAMPLE_ZONE);
const TAKES = ["held", "booked", "attended", "no_show"];
const LIVE = ["active", "ending"];
const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
export const weekdayOf = (day: string): string => WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()]!;

interface Pack { id: string; product: string; holder: string; for: string; usedEarlier: number; bought: string; ended: boolean }
export interface SampleDeskOptions {
  /** Doors to answer as a live install does while they wait. */
  without?: readonly StaffDoorId[];
  role: string;
  /** The person's own locations, or null for all. */
  places: readonly string[] | null;
  who: string;
  /** The packs, when several people's screens are open on one studio. */
  held?: HeldPacks;
}
/** The packs people hold, and which pack or membership a booking spends. */
export interface HeldPacks { packs: Pack[]; spends: Map<string, string> }
export const heldPacks = (): HeldPacks => ({
  packs: (studio.vouchers as unknown as { id: string; product: string; holder: string; earmarkedFor?: string; bought: string; usedEarlier: number; state: string }[])
    .map((v) => ({ id: v.id, product: v.product, holder: v.holder, for: v.earmarkedFor ?? v.holder, usedEarlier: v.usedEarlier, bought: at(v.bought), ended: v.state === "ended" })),
  spends: new Map((studio.bookings as unknown as { id: string; way: string; holdingRef?: string }[]).filter((b) => b.way === "pack" && b.holdingRef !== undefined).map((b) => [b.id, b.holdingRef!])),
});

export interface SampleDesk {
  desk: DeskDoors;
  /** Somebody's marks changed: whether they may book follows. */
  marked(person: unknown): void;
  /** A weekly class or a closure saved: the classes follow, as Adminium's own run makes them. Called before the save. */
  follow(table: string, values: Row, id: string | null): (saved: Row) => void;
}
export function sampleDesk(keep: Keeper, now: () => number, options: SampleDeskOptions): SampleDesk {
  const shut = new Set(options.without ?? []);
  const door = <A extends unknown[], T>(id: StaffDoorId, run: (...args: A) => T) => async (...args: A): Promise<Awaited<T>> => {
    if (shut.has(id)) throw new DoorWaits(id);
    return await run(...args);
  };
  const iso = () => new Date(now()).toISOString();
  const today = () => dayOf(iso());
  const row = (table: string, id: unknown): Row => {
    const found = keep.find(table, id);
    if (found === undefined) throw new SaveRefused("NOT_FOUND", { table });
    return found;
  };
  const name = (person: unknown) => str(keep.find("people", person)?.["name"]) ?? "";
  const reaches = (location: unknown) => options.places === null || options.places.includes(String(location));
  const setting = (c: string) => num(keep.setting(c)) ?? 0;

  // ── packs: Offers keeps them, so the sample does here ──
  const { packs, spends } = options.held ?? heldPacks();
  const standing = (b: Row) => TAKES.includes(String(b["state"])) || (b["state"] === "late_cancelled" && !yes(b["refilled"]));
  const usesOf = (p: Pack) => keep.list("bookings").filter((b) => spends.get(String(b["id"])) === p.id && standing(b));
  const productOf = (p: Pack) => row("pack_products", p.product);
  const leftOf = (p: Pack) => (num(productOf(p)["classes"]) ?? 0) - p.usedEarlier - usesOf(p).length;
  const untilOf = (p: Pack): string | null => {
    const first = p.usedEarlier > 0 ? dayOf(p.bought) : usesOf(p).map((b) => dayOf(b["starts_at"])).sort()[0];
    return first === undefined ? null : addDays(addMonths(first, Math.round((num(productOf(p)["valid_days"]) ?? 0) / 30.4)), -1);
  };

  const sessionOf = (id: string) => {
    const s = row("sessions", id);
    if (!reaches(s["location_id"])) throw new SaveRefused("NOT_FOUND", { table: "sessions" });
    return s;
  };
  const planOf = (m: Row) => row("membership_plans", m["plan_id"]);
  const linked = (table: string, column: string, id: unknown, value: string) => keep.list(table).filter((r) => r[column] === id).map((r) => String(r[value]));
  const planCovers = (plan: Row, s: Row) =>
    (yes(plan["everywhere"]) || linked("plan_locations", "plan_id", plan["id"], "location_id").includes(String(s["location_id"]))) &&
    (plan["covers"] === "chosen" ? linked("plan_class_types", "plan_id", plan["id"], "class_type_id").includes(String(s["class_type_id"])) : s["kind"] === "class");
  const packCovers = (p: Pack, s: Row) => {
    const product = productOf(p);
    if (placesIn(product)?.includes(String(s["location_id"])) === false) return false;
    return product["covers"] === "item" ? product["class_type_id"] === s["class_type_id"] : [s["group_id"], s["wide_group_id"]].includes(product["group_id"]);
  };
  const pauseOf = (m: Row, day: string) => keep.list("pauses").find((p) => p["membership_id"] === m["id"] && ["booked", "running"].includes(String(p["state"])) && day >= String(p["from_on"]) && day <= String(p["until_on"]));
  /** Counted from the membership's own first day, never from the first of the calendar's month. */
  const used = (m: Row, day: string): { count: number; of: number | null; per: "week" | "month"; resets: string } => {
    const plan = planOf(m);
    const month = num(plan["per_month"]);
    const week = num(plan["per_week"]);
    let from = mondayOf(day);
    let to = addDays(from, 7);
    if (month !== null) {
      const start = dayOf(m["joined_at"]);
      let n = 0;
      while (addMonths(start, n + 1) <= day) n += 1;
      [from, to] = [addMonths(start, n), addMonths(start, n + 1)];
    }
    const count = keep.list("bookings").filter((b) => b["membership_id"] === m["id"] && standing(b) && dayOf(b["starts_at"]) >= from && dayOf(b["starts_at"]) < to).length;
    return { count, of: month ?? week, per: month !== null ? "month" : "week", resets: to };
  };
  const isMinor = (p: Row) => underAge(str(p["born_on"]), today(), setting("age_of_majority"));
  const guardians = (person: string) => keep.list("guardian_links").filter((l) => l["child_id"] === person && l["state"] === "active").map((l) => String(l["guardian_id"]));

  const waysFor = (person: string, s: Row): SheetWay[] => {
    const day = dayOf(s["starts_at"]);
    const ways: SheetWay[] = [];
    for (const m of keep.list("memberships").filter((x) => x["person_id"] === person && !["ended", "pending"].includes(String(x["status"])))) {
      const plan = planOf(m);
      if (!planCovers(plan, s)) continue;
      const base = { way: "membership" as const, id: String(m["id"]), name: str(plan["name"]) ?? "" };
      const u = used(m, day);
      const pause = pauseOf(m, day);
      const starts = EXTRA.starts[String(m["id"])];
      if (starts !== undefined && day < starts) ways.push({ ...base, canBook: false, reason: "starts", params: { at: starts } });
      else if (pause !== undefined) ways.push({ ...base, canBook: false, reason: "paused", params: { until: pause["until_on"] } });
      else if (!LIVE.includes(String(m["status"])) && m["status"] !== "paused") ways.push({ ...base, canBook: false, reason: "past-due", params: {} });
      else if (m["status"] === "ending" && day > String(m["paid_through"])) ways.push({ ...base, canBook: false, reason: "ends", params: { at: m["paid_through"] } });
      else if (u.of !== null && u.count >= u.of) ways.push({ ...base, used: u, canBook: false, reason: u.per, params: { of: u.of, resets: u.resets } });
      else ways.push({ ...base, used: u, canBook: true });
    }
    const held = packs.filter((p) => p.for === person && !p.ended && packCovers(p, s)).map((p) => ({ p, left: leftOf(p), until: untilOf(p) })).filter((x) => x.left > 0 && (x.until === null || day <= x.until));
    for (const { p, left, until } of held.sort((a, b) => (a.until ?? "9").localeCompare(b.until ?? "9"))) ways.push({ way: "pack", id: p.id, name: str(productOf(p)["name"]) ?? "", left, of: num(productOf(p)["classes"]), until, canBook: true });
    ways.sort((a, b) => Number(b.canBook) - Number(a.canBook));
    const price = num(s["drop_in_price"]);
    if (price !== null && price > 0) ways.push({ way: "single", id: null, price: price.toFixed(2), canBook: true });
    return ways;
  };
  const signedNow = (person: string) => {
    const current = keep.list("house_rules").find((r) => r["state"] === "current");
    return current === undefined || keep.list("rule_signatures").some((r) => r["person_id"] === person && String(r["rules_id"]) === String(current["id"]));
  };
  const freeSpots = (s: Row): Row[] | null => {
    if (!yes(keep.find("rooms", s["room_id"])?.["pick_spot"])) return null;
    const day = dayOf(s["starts_at"]);
    const taken = new Set(keep.list("bookings").filter((b) => b["session_id"] === s["id"] && TAKES.includes(String(b["state"]))).map((b) => b["spot_id"]));
    return keep.list("spots").filter((x) => x["room_id"] === s["room_id"] && yes(x["active"]) && !taken.has(x["id"]) && !keep.list("spot_blocks").some((b) => b["spot_id"] === x["id"] && day >= String(b["from_on"]) && (b["until_on"] == null || day <= String(b["until_on"]))));
  };
  const refusalFor = (person: string, s: Row): SheetRefusal | null => {
    if (s["state"] !== "planned" || Date.parse(String(s["ends_at"])) <= now()) return { reason: "over", params: {} };
    const blocked = str(row("people", person)["blocked_until"]);
    if (blocked !== null && Date.parse(blocked) > now()) return { reason: "blocked", params: { until: blocked } };
    const owed = keep.list("owed").find((o) => o["person_id"] === person && o["state"] === "unpaid");
    if (owed !== undefined) return { reason: "owes", params: { amount: owed["due"] } };
    const type = row("class_types", s["class_type_id"]);
    const [from, to] = [num(type["age_from"]), num(type["age_to"])];
    if (from !== null || to !== null) {
      const born = str(row("people", person)["born_on"]);
      const age = born === null ? null : ageOn(born, dayOf(s["starts_at"]));
      if (age === null) return { reason: "age-unknown", params: {} };
      if (age < (from ?? 0) || age > (to ?? 200)) return { reason: "age", params: { from, to, age } };
    }
    const mine = keep.list("bookings").filter((b) => b["person_id"] === person && TAKES.includes(String(b["state"])));
    if (mine.some((b) => b["session_id"] === s["id"])) return { reason: "booked", params: {} };
    for (const b of mine) {
      const other = keep.find("sessions", b["session_id"]);
      if (other !== undefined && other["state"] !== "cancelled" && String(other["starts_at"]) < String(s["ends_at"]) && String(s["starts_at"]) < String(other["ends_at"])) return { reason: "overlap", params: { title: other["title"], startsAt: other["starts_at"] } };
    }
    if ((num(s["booked"]) ?? 0) >= (num(s["places"]) ?? 0) || freeSpots(s)?.length === 0) return { reason: "full", params: {} };
    return null;
  };

  // ── who ──
  const reachesPerson = (p: Row) => options.places === null || reaches(p["home_location_id"]) || keep.list("bookings").some((b) => b["person_id"] === p["id"] && reaches(b["location_id"]));
  const byCode = (text: string): Row | undefined => {
    const plain = text.trim().toLowerCase();
    return keep.list("bookings").find((b) => str(b["pass_code"])?.toLowerCase() === plain || String(b["id"]).toLowerCase() === plain);
  };
  const byAddress = (text: string): Row | undefined => keep.list("people").find((p) => str(p["email"])?.toLowerCase() === text.trim().toLowerCase());
  const personOf = (who: Who): Row => {
    if ("person" in who) {
      const p = row("people", who.person);
      if (!reachesPerson(p)) throw new SaveRefused("NOT_FOUND", { table: "people" });
      return p;
    }
    const p = byAddress(who.exact) ?? keep.find("people", byCode(who.exact)?.["person_id"]);
    if (p === undefined) throw new DeskRefused("nobody");
    return p;
  };

  const cutOff = (b: Row, s: Row): string => [str(b["promoted_free_until"]), str(s["cancel_until"])].filter((x) => x !== null).sort((x, y) => Date.parse(y) - Date.parse(x))[0] ?? String(s["starts_at"]);
  const sheet = (session: string, who: Who): DeskSheet => {
    const s = sessionOf(session);
    const p = personOf(who);
    const id = String(p["id"]);
    const own = keep.list("bookings").find((b) => b["session_id"] === session && b["person_id"] === id && TAKES.includes(String(b["state"])));
    const late = own !== undefined && Date.parse(cutOff(own, s)) <= now();
    const minor = isMinor(p);
    const link = Object.values(EXTRA.links).find((l) => l.person === id);
    return {
      person: { id, name: name(id), home: str(p["home_location_id"]) },
      payers: [...(minor ? guardians(id) : [id]), ...(minor && str(p["email"]) !== null ? [id] : [])].map((x) => ({ id: x, name: name(x) })),
      refusal: refusalFor(id, s),
      booking: own === undefined ? null : {
        id: String(own["id"]), state: String(own["state"]), way: own["way"] as SheetWay["way"], name: usedName(own), spot: str(own["spot_id"]), freeUntil: cutOff(own, s), late,
        loses: { kind: !late ? null : own["way"] === "pack" ? "credit" : own["way"] === "single" ? "price" : "count", mark: late && own["way"] === "membership", fee: late && own["way"] === "membership" && num(s["fee_applies"]) === 1 ? (num(s["fee_amount"]) ?? 0).toFixed(2) : null },
      },
      ways: waysFor(id, s), signed: signedNow(id), spots: freeSpots(s)?.map((x) => ({ id: String(x["id"]), name: String(x["name"]) })) ?? null,
      prepared: link === undefined ? null : { name: str(row("pack_products", link.pack)["name"]) ?? "", amount: num(row("pack_products", link.pack)["price"]) ?? 0, sentAt: at(link.at) },
    };
  };
  const usedName = (b: Row): string | null => {
    if (b["way"] === "membership") return str(planOf(row("memberships", b["membership_id"]))["name"]);
    const pack = packs.find((p) => p.id === spends.get(String(b["id"])));
    return pack === undefined ? null : str(productOf(pack)["name"]);
  };
  const place = (ask: { session: string; person: string; way: SheetWay; payer: string; spot: string | null; channel: "desk" | "list"; held?: boolean; promoted?: boolean }): Row => {
    const s = row("sessions", ask.session);
    const free = freeSpots(s);
    const spot = free === null ? null : (free.find((x) => x["id"] === ask.spot) ?? (ask.spot === null ? free[0] : undefined));
    if (spot === undefined) throw new DeskRefused(ask.spot === null ? "full" : "spot-taken");
    const pack = ask.way.way === "pack";
    const price = num(s["drop_in_price"]) ?? 0;
    const made = keep.create("bookings", {
      session_id: ask.session, person_id: ask.person, booked_by_id: ask.payer, payer_id: ask.payer, way: ask.way.way, membership_id: ask.way.way === "membership" ? ask.way.id : null, spot_id: spot?.["id"] ?? null,
      state: ask.held === true ? "held" : "booked", channel: ask.channel, proved: true, promoted: ask.promoted ?? false,
      ...(ask.promoted === true ? { promoted_free_until: new Date(Date.parse(String(s["starts_at"])) - setting("promoted_free_minutes") * 60_000).toISOString() } : {}),
      ...(pack ? { line_discount: price, discount: price } : {}),
    });
    if (pack) spends.set(String(made["id"]), ask.way.id!);
    return made;
  };
  const book = (ask: DeskBooking): Booked => {
    const s = sessionOf(ask.session);
    const p = row("people", ask.person);
    const no = refusalFor(ask.person, s);
    if (no !== null) throw new DeskRefused(no.reason, no.params);
    const ways = waysFor(ask.person, s);
    const way = ways.find((w) => (ask.way === undefined ? w.canBook && w.way !== "single" : w.way === ask.way && (ask.id == null || w.id === ask.id)));
    if (way === undefined || !way.canBook) throw new DeskRefused(way?.reason ?? "nothing", way?.params);
    const payer = ask.payer ?? (isMinor(p) ? (guardians(ask.person)[0] ?? ask.person) : ask.person);
    const link = way.way === "single" && ask.pays?.by !== undefined && ask.pays.by === "link";
    // A private is booked at once with something to pay; a walk-in's place is theirs once the link is paid.
    const held = link && s["kind"] !== "private";
    const made = place({ session: ask.session, person: ask.person, way, payer, spot: ask.spot ?? null, channel: "desk", held });
    if (way.way === "single" && ask.pays !== undefined && ask.pays.by !== "link") keep.create("payments", { booking_id: made["id"], amount: num(made["total"]), method: ask.pays.by === "terminal" ? "card" : ask.pays.by, till_receipt: ask.pays.by === "till" ? ask.pays.receipt : null, payment_ref: ask.pays.by === "till" ? null : ask.pays.receipt, paid_at: iso() });
    // Somebody let in after the start is in: never marked as missed a minute later.
    if (!held && Date.parse(String(s["starts_at"])) <= now()) keep.update("bookings", String(made["id"]), { state: "attended", came_by: "desk" }, "owner");
    const waiting = keep.list("waiting_list").find((w) => w["session_id"] === ask.session && w["person_id"] === ask.person && ["waiting", "offered"].includes(String(w["state"])));
    if (waiting !== undefined) keep.update("waiting_list", String(waiting["id"]), { state: "booked", booking_id: made["id"] }, "owner");
    return { booking: String(made["id"]), used: usedName(made), held, signed: signedNow(ask.person) };
  };

  // ── the list ──
  const waitingOn = (session: string) => keep.list("waiting_list").filter((w) => w["session_id"] === session && w["state"] === "waiting").sort((a, b) => (num(b["priority"]) ?? 0) - (num(a["priority"]) ?? 0) || String(a["joined_at"]).localeCompare(String(b["joined_at"])));
  const best = (person: string, s: Row) => waysFor(person, s).find((w) => w.canBook && w.way !== "single");
  const verdictOf = (w: Row, s: Row): Verdict => {
    const person = String(w["person_id"]);
    const way = best(person, s);
    const cutoff = Date.parse(String(s["list_cutoff_at"]));
    if (way !== undefined && signedNow(person)) return { person, then: "booked", holds: { name: way.name ?? "", left: way.left ?? null } };
    return { person, then: way === undefined && cutoff - now() >= setting("claim_minutes") * 60_000 ? "offered" : "passed", holds: way === undefined ? null : { name: way.name ?? "", left: way.left ?? null } };
  };
  /** A place that freed goes to the first who can be booked, before the list stops. */
  const moveOn = (session: string, spot: string | null): Row | null => {
    const s = row("sessions", session);
    if (str(s["list_cutoff_at"]) === null || Date.parse(String(s["list_cutoff_at"])) <= now()) return null;
    for (const w of waitingOn(session)) {
      const verdict = verdictOf(w, s);
      const person = String(w["person_id"]);
      const no = refusalFor(person, s);
      if (verdict.then !== "booked" || (no !== null && no.reason !== "full")) continue;
      const made = place({ session, person, way: best(person, s)!, payer: person, spot, channel: "list", promoted: true });
      keep.update("waiting_list", String(w["id"]), { state: "booked", booking_id: made["id"] }, "owner");
      return made;
    }
    return null;
  };

  // ── the door ──
  const look = (text: string, location: string): Entry => {
    const kiosk = options.role === "kiosk";
    // A tablet stands at its own location, whatever it says.
    if (kiosk) location = options.places?.[0] ?? "";
    const code = byCode(text);
    const person = code === undefined ? byAddress(text) : keep.find("people", code["person_id"]);
    if (person === undefined) return { ok: false, why: "unknown", person: null };
    const id = String(person["id"]);
    const said = kiosk ? null : { id, name: name(id) };
    const day = today();
    const mine = keep.list("bookings").filter((b) => b["person_id"] === id && TAKES.includes(String(b["state"])) && b["state"] !== "held").sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"])));
    const todays = code !== undefined ? mine.filter((b) => b["id"] === code["id"] && dayOf(b["starts_at"]) === day) : mine.filter((b) => dayOf(b["starts_at"]) === day);
    const facts = (b: Row) => {
      const s = row("sessions", b["session_id"]);
      return { booking: String(b["id"]), title: str(s["title"]) ?? "", startsAt: String(s["starts_at"]), place: str(row("locations", s["location_id"])["name"]) ?? "", room: str(row("rooms", s["room_id"])["name"]) ?? "", spot: str(keep.find("spots", b["spot_id"])?.["name"]) };
    };
    const quiet = <T extends object>(more: T): Partial<T> => (kiosk ? {} : more);
    const next = code ?? mine.find((b) => Date.parse(String(b["starts_at"])) > now());
    if (todays.length === 0) {
      const blocked = str(person["blocked_until"]);
      const owed = keep.list("owed").find((o) => o["person_id"] === id && o["state"] === "unpaid");
      if (!kiosk && blocked !== null && Date.parse(blocked) > now()) return { ok: false, why: "blocked", person: said, at: blocked };
      if (!kiosk && owed !== undefined) return { ok: false, why: "owes", person: said, amount: num(owed["due"]) ?? 0 };
      return { ok: false, why: "none", person: said, ...quiet(next === undefined ? {} : facts(next)) };
    }
    const here = todays.filter((b) => b["location_id"] === location);
    if (here.length === 0) return { ok: false, why: "elsewhere", person: said, ...quiet(facts(todays[0]!)) };
    const open = here.find((b) => b["state"] === "booked" && Date.parse(String(row("sessions", b["session_id"])["ends_at"])) > now()) ?? here.find((b) => b["state"] === "no_show" && Date.parse(String(row("sessions", b["session_id"])["ends_at"])) > now()) ?? here.at(-1)!;
    const s = row("sessions", open["session_id"]);
    if (open["state"] === "attended") return { ok: false, why: "in", person: said, at: String(open["came_at"]), ...quiet(facts(open)) };
    if (Date.parse(String(s["ends_at"])) <= now()) return { ok: false, why: "over", person: said, ...quiet(facts(open)) };
    const from = new Date(Date.parse(String(s["starts_at"])) - setting("pass_minutes") * 60_000).toISOString();
    if (Date.parse(from) > now()) return { ok: false, why: "early", person: said, at: from, ...quiet(facts(open)) };
    if (!signedNow(id)) return { ok: false, why: "rules", person: said, ...facts(open), sign: true };
    const pack = packs.find((p) => p.id === spends.get(String(open["id"])));
    const f = facts(open);
    return {
      ok: true, booking: f.booking, person: said, first: name(id).split(" ")[0]!, title: f.title, startsAt: f.startsAt, spot: f.spot, room: f.room, instructor: str(keep.find("instructors", s["instructor_id"])?.["name"]), promoted: yes(open["promoted"]),
      used: kiosk || usedName(open) === null ? null : { name: usedName(open)!, left: pack === undefined ? null : leftOf(pack) }, signed: true,
    };
  };

  // ── the timetable's preview ──
  const horizon = () => addDays(mondayOf(today()), 7 * (setting("weeks_ahead") + 1));
  const heldIn = (s: Row) => (num(s["booked"]) ?? 0) + (num(s["waiting"]) ?? 0);
  const closedOn = (day: string, location: string) => keep.list("closures").some((c) => yes(c["active"]) && (c["location_id"] == null || c["location_id"] === location) && day >= String(c["from_on"]) && day <= String(c["to_on"]));
  const tally = (rows: Preview["rows"]): Preview => ({
    rows, elsewhere: 0,
    counts: { ...(Object.fromEntries((["made", "moved", "changed", "removed", "kept", "refused"] as Fate[]).map((w) => [w, rows.filter((r) => r.what === w).length])) as Record<Fate, number>), held: rows.reduce((n, r) => n + r.held, 0) },
  });
  const previewSlot = (values: Row, id: string | null): Preview => {
    const before = id === null ? null : row("timetable_slots", id);
    const slot: Row = { ...(before ?? { active: true, minutes: 50, from_on: today() }), ...values };
    const location = String(row("rooms", slot["room_id"])["location_id"]);
    const since = str(slot["changes_from"]) ?? today();
    const rows: Preview["rows"] = [];
    const made = keep.list("sessions").filter((s) => id !== null && s["slot_id"] === id);
    for (let monday = mondayOf(today()); monday < horizon(); monday = addDays(monday, 7)) {
      const day = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n)).find((d) => weekdayOf(d) === slot["weekday"])!;
      const starts = instantIn(day, String(slot["starts"]), SAMPLE_ZONE);
      const ends = new Date(Date.parse(starts) + (num(slot["minutes"]) ?? 50) * 60_000).toISOString();
      const one = made.find((s) => mondayOf(String(s["slot_on"])) === monday);
      const wanted = yes(slot["active"]) && day >= String(slot["from_on"]) && (slot["until_on"] == null || day <= String(slot["until_on"])) && !closedOn(day, location);
      const says = (what: Fate, because: string | null = null, byHand: string[] = []) => rows.push({ id: one === undefined ? null : String(one["id"]), what, startsAt: starts, from: one === undefined || String(one["starts_at"]) === starts ? null : String(one["starts_at"]), because, byHand, held: one === undefined ? 0 : heldIn(one), title: str(keep.find("class_types", slot["class_type_id"])?.["name"]) });
      if (day < since || Date.parse(starts) <= now() || (one !== undefined && (one["state"] !== "planned" || Date.parse(String(one["starts_at"])) <= now()))) continue;
      if (!wanted) {
        if (one !== undefined) says(heldIn(one) > 0 ? "kept" : "removed", heldIn(one) > 0 ? "held" : null);
        continue;
      }
      const hands = one === undefined ? [] : ([["time_by_hand", "time"], ["room_by_hand", "room"], ["places_by_hand", "places"]] as const).filter(([c]) => yes(one[c])).map(([, w]) => w);
      const busy = keep.list("sessions").find((s) => s["id"] !== one?.["id"] && s["state"] !== "cancelled" && String(s["starts_at"]) < ends && starts < String(s["ends_at"]) && ((slot["instructor_id"] != null && s["instructor_id"] === slot["instructor_id"]) || s["room_id"] === slot["room_id"]));
      if (busy !== undefined && (one === undefined || String(one["starts_at"]) !== starts || one["room_id"] !== slot["room_id"] || one["instructor_id"] !== slot["instructor_id"])) says("refused", busy["instructor_id"] === slot["instructor_id"] ? "instructor" : "room");
      else if (one === undefined) says("made");
      else if (hands.length > 0) says("kept", "by-hand", hands);
      else if (String(one["starts_at"]) !== starts) says(heldIn(one) > 0 && dayOf(one["starts_at"]) !== day ? "kept" : "moved", heldIn(one) > 0 && dayOf(one["starts_at"]) !== day ? "held" : null);
      else if (["class_type_id", "room_id", "instructor_id", "places"].some((c) => String(one[c] ?? "") !== String(slot[c] ?? ""))) says("changed");
    }
    return tally(rows);
  };
  const previewClosure = (values: Row, id: string | null): Preview => {
    const c: Row = { ...(id === null ? {} : row("closures", id)), ...values };
    const inside = keep.list("sessions").filter((s) => s["state"] === "planned" && Date.parse(String(s["starts_at"])) > now() && (c["location_id"] == null || s["location_id"] === c["location_id"]) && dayOf(s["starts_at"]) >= String(c["from_on"]) && dayOf(s["starts_at"]) <= String(c["to_on"]));
    return tally(inside.filter((s) => reaches(s["location_id"])).map((s) => ({ id: String(s["id"]), what: heldIn(s) > 0 || s["slot_id"] == null ? "kept" : "removed", startsAt: String(s["starts_at"]), from: null, because: heldIn(s) > 0 ? "held" : s["slot_id"] == null ? "made-by-hand" : null, byHand: [], held: heldIn(s), title: str(s["title"]) })));
  };

  /** A rule of booking or of pay changed: every class that has not started takes it, as the timetable's word has it. */
  const reach = () => {
    const own = (s: Row, c: string) => num(row("class_types", s["class_type_id"])[c]) ?? num(row("locations", s["location_id"])[c]) ?? setting(c);
    const before = (s: Row, c: string) => new Date(Date.parse(String(s["starts_at"])) - own(s, c) * 3_600_000).toISOString();
    for (const s of keep.list("sessions").filter((x) => x["state"] === "planned" && Date.parse(String(x["starts_at"])) > now())) {
      const free = before(s, "cancel_hours");
      // Nobody already in loses time to cancel.
      if (heldIn(s) === 0 || free > String(s["cancel_until"])) s["cancel_until"] = free;
      s["list_cutoff_at"] = before(s, "list_cutoff_hours");
      s["fee_applies"] = num(keep.setting("fee_applies")) ?? 0;
      s["fee_amount"] = keep.setting("fee_amount");
      keep.copyAgain("sessions", String(s["id"]), ["instructor_id", "pay_rule_id"]);
    }
  };
  const follow = (table: string, values: Row, id: string | null) => {
    if (shut.has("preview")) return () => undefined;
    if (table !== "timetable_slots" && table !== "closures") return reach;
    const plan = table === "closures" ? previewClosure(values, id) : previewSlot(values, id);
    return (saved: Row) => {
      const rule = (starts: string, hours: number) => new Date(Date.parse(starts) - hours * 3_600_000).toISOString();
      for (const r of plan.rows) {
        if (r.what === "removed") keep.remove("sessions", r.id!);
        if (table === "closures" || r.startsAt === null) continue;
        const ends = new Date(Date.parse(r.startsAt) + (num(saved["minutes"]) ?? 50) * 60_000).toISOString();
        const release = instantIn(addDays(mondayOf(dayOf(r.startsAt)), -1), str(keep.setting("release_time")) ?? "12:00", SAMPLE_ZONE);
        const carried = { class_type_id: saved["class_type_id"], room_id: saved["room_id"], instructor_id: saved["instructor_id"], places: saved["places"], online_places: saved["online_places"] ?? saved["places"], starts_at: r.startsAt, ends_at: ends, slot_on: dayOf(r.startsAt), cancel_until: rule(r.startsAt, setting("cancel_hours")), list_cutoff_at: rule(r.startsAt, setting("list_cutoff_hours")) };
        if (r.what === "made") keep.create("sessions", { ...carried, slot_id: saved["id"], opens_at: release, members_open_at: rule(release, setting("members_earlier_hours")), list_on: true, fee_applies: 1, fee_amount: keep.setting("fee_amount") });
        else if (r.what === "moved" || r.what === "changed") keep.update("sessions", r.id!, carried, "owner");
        else if (r.what === "refused" && !keep.list("slot_refusals").some((x) => x["slot_id"] === saved["id"] && x["slot_on"] === dayOf(r.startsAt))) keep.create("slot_refusals", { slot_id: saved["id"], slot_on: dayOf(r.startsAt), reason: r.because === "room" ? "room" : "instructor" });
      }
    };
  };

  /** So many marks in so many days stop booking for a while, counted from the last of them. */
  const marked = (person: unknown) => {
    const since = now() - setting("strikes_days") * 86_400_000;
    const counting = keep.list("strikes").filter((x) => x["person_id"] === person && num(x["counts"]) === 1 && Date.parse(String(x["created_at"])) > since).map((x) => String(x["created_at"])).sort();
    const until = counting.length < setting("strikes_count") ? null : instantIn(addDays(dayOf(counting.at(-1)), setting("strikes_block_days")), "00:00", SAMPLE_ZONE);
    row("people", person)["blocked_until"] = until !== null && Date.parse(until) > now() ? until : null;
  };

  // ── memberships ──
  const providerOf = (id: string) => (studio.memberships as { id: string; provider: string }[]).find((m) => m.id === id)?.provider.toLowerCase() ?? "stripe";
  const offers = new Map(extra.priceChange.answers.map(([member, person, answer]) => [member!, { person: person!, answer: answer as "accepted" | "waiting" | "kept" }]));
  const requests: SeriousRequest[] = Object.entries(EXTRA.requests).map(([id, r]) => ({ id, member: r.membership, receivedAt: at(r.receivedAt), wishedOn: null, fallbackAt: null, reason: "I can no longer train for the long term. I will upload a certificate.", viaPage: true, state: "open", currency: "EUR" }));
  const cancelled = new Map<string, { by: string; at: string }>(Object.entries(EXTRA.cancelledAt).map(([id, moment]) => [id, { by: "member", at: at(moment) }]));
  const panel = (membership: string): MemberPanel | null => {
    const m = keep.find("memberships", membership);
    if (m === undefined) return null;
    const status = String(m["status"]);
    const ending = status === "ending";
    const actions: MemberAction[] = status === "ended" ? [] : [...(status === "active" ? (["pause", "change"] as const) : []), ...(status === "paused" ? (["resume"] as const) : []), ...(ending ? (["undo-cancel"] as const) : (["cancel"] as const)), "record-cancel", ...(options.role === "owner" ? (["cancel-now"] as const) : [])];
    const offer = offers.get(membership);
    const kept = cancelled.get(membership);
    return {
      id: membership, status, endsAt: ending ? str(m["paid_through"]) : null, cancelledBy: ending ? (kept?.by ?? "member") : null, cancelReceivedAt: ending ? (kept?.at ?? null) : null, pauseFrom: null, provider: providerOf(membership), actions,
      plans: keep.list("membership_plans").filter((p) => yes(p["active"]) && p["id"] !== m["plan_id"] && !yes(p["guardians_only"])).map((p) => ({ key: String(p["id"]), name: String(p["name"]), amount: num(p["price"]) ?? 0 })),
      offer: offer === undefined ? null : { amount: extra.priceChange.to, previous: extra.priceChange.from, from: extra.priceChange.on, offeredAt: at(extra.priceChange.askedAt), acceptedAt: offer.answer === "accepted" ? at(extra.priceChange.askedAt) : null },
      waiting: requests.some((r) => r.member === membership && r.state === "open"),
      unused: options.role === "owner" && status !== "ended" ? (num(planOf(m)["price"]) ?? null) : null,
    };
  };
  /** The end of the minimum term, or of the month running now once it is over. */
  const endsWhen = (m: Row): string => {
    const plan = planOf(m);
    const start = dayOf(m["joined_at"]);
    const minimum = num(plan["minimum_periods"]);
    const term = minimum === null ? null : addDays(addMonths(start, minimum), -1);
    const paid = str(m["paid_through"]) ?? today();
    return term !== null && term > paid ? term : paid;
  };

  let sampleIn = true;
  const all: DeskDoors = {
    open: (id) => !shut.has(id),
    sheet: door("book", (session: string, who: Who) => sheet(session, who)),
    book: door("book", book),
    giveUp: door("book", ({ session, person, excused }: { session: string; person: string; excused?: boolean }) => {
      const s = sessionOf(session);
      const b = keep.list("bookings").find((x) => x["session_id"] === session && x["person_id"] === person && ["booked", "held"].includes(String(x["state"])));
      if (b === undefined) throw new DeskRefused("not-booked");
      const late = b["state"] === "booked" && Date.parse(cutOff(b, s)) <= now();
      const spot = str(b["spot_id"]);
      keep.update("bookings", String(b["id"]), { state: b["state"] === "held" ? "lapsed" : late ? "late_cancelled" : "cancelled", ...(excused === true ? { excused: true } : {}) }, "owner");
      if (moveOn(session, spot) !== null && late) {
        keep.update("bookings", String(b["id"]), { refilled: true }, "owner");
        // Filled in the same moment, so no fee is asked.
        for (const f of keep.list("fees").filter((x) => x["booking_id"] === b["id"] && x["state"] === "waiting")) keep.remove("fees", String(f["id"]));
      }
      return { late, gaveBack: num(b["gives_back"]) === 1 };
    }),
    moveSpot: door("book", ({ session, person, spot }: { session: string; person: string; spot: string }) => {
      const b = keep.list("bookings").find((x) => x["session_id"] === session && x["person_id"] === person && TAKES.includes(String(x["state"])));
      if (b === undefined) throw new DeskRefused("not-booked");
      if (freeSpots(sessionOf(session))?.some((x) => x["id"] === spot) !== true) throw new DeskRefused("spot-taken");
      keep.update("bookings", String(b["id"]), { spot_id: spot }, "owner");
    }),
    verdicts: door("list", (session: string) => new Map(waitingOn(session).map((w) => [String(w["id"]), verdictOf(w, row("sessions", session))]))),
    find: async (exact) => {
      const p = byAddress(exact);
      return p === undefined ? null : { id: String(p["id"]), name: name(p["id"]), home: str(p["home_location_id"]) };
    },
    look: door("pass", look),
    letIn: async (booking) => {
      keep.update("bookings", booking, { state: "attended", came_by: options.role === "kiosk" ? "kiosk" : options.role === "instructor" ? "instructor" : "desk" }, options.role);
    },
    signRules: door("sign", (booking: string, typed: string) => {
      const b = row("bookings", booking);
      const current = keep.list("house_rules").find((r) => r["state"] === "current")!;
      keep.create("rule_signatures", { person_id: b["person_id"], rules_id: current["id"], typed_name: typed, where: options.role === "kiosk" ? "kiosk" : "desk" });
    }),
    kiosk: door("pass", () => {
      const rules = keep.list("house_rules").find((r) => r["state"] === "current");
      return { studio: str(keep.setting("studio_name")) ?? "", place: str(keep.find("locations", options.places?.[0])?.["name"]) ?? "", on: yes(keep.setting("kiosk_on")) && keep.list("devices").some((d) => d["location_id"] === options.places?.[0] && yes(d["active"])), rules: rules === undefined ? null : { version: num(rules["version"]) ?? 1, body: str(rules["body"]) ?? "", from: str(rules["published_at"]) } };
    }),
    previewSlot: door("preview", previewSlot),
    previewClosure: door("preview", previewClosure),
    holidays: door("holidays", () => ({ ...extra.holidays, days: extra.holidays.days.map((d) => ({ id: null, ...d })) })),
    prepare: door("sell", ({ person }: { person: string; pack: string }) => ({ sentTo: str(row("people", person)["email"]) ?? "" })),
    packs: async (people) => packs.filter((p) => !p.ended && (people.includes(p.for) || people.includes(p.holder))).map((p): HeldPack => ({ id: p.id, name: str(productOf(p)["name"]) ?? "", left: leftOf(p), of: num(productOf(p)["classes"]) ?? 0, until: untilOf(p), holder: p.holder, forPerson: p.for === p.holder ? null : p.for })),
    lastVisits: async () => {
      const out = new Map<string, string>(Object.entries(extra.lastVisits).map(([k, v]) => [k, instantIn(v, "12:00", SAMPLE_ZONE)]));
      for (const b of keep.list("bookings")) if (b["state"] === "attended" && (out.get(String(b["person_id"])) ?? "") < String(b["starts_at"])) out.set(String(b["person_id"]), String(b["starts_at"]));
      return out;
    },
    // The made-up studio's own people, as its rows name them.
    signIns: async () => (options.role !== "owner" ? null : (studio.staff as { id: string; name: string; role: StaffRole }[]).map((s) => ({ id: `@${s.id}`, name: s.name, email: `${s.id}@example.com`, roles: [s.role], ready: true, sample: false }))),
    // No health answer is ever in the sample.
    shares: door("health", (): string[] => []),
    health: door("health", (): never => {
      throw new SaveRefused("NOT_FOUND");
    }),
    panel: async (membership) => panel(membership),
    act: async (id, input) => {
      const m = row("memberships", id);
      const day = today();
      if (input.action === "pause") m["status"] = "paused";
      else if (input.action === "resume") {
        m["status"] = "active";
        for (const p of keep.list("pauses").filter((x) => x["membership_id"] === id && x["state"] === "running")) keep.update("pauses", String(p["id"]), { state: "over" }, "owner");
      } else if (input.action === "undo-cancel") m["status"] = "active";
      else if (input.action === "change") m["next_plan_id"] = input.plan;
      else if (input.action === "move-price") offers.set(id, { person: String(m["person_id"]), answer: "waiting" });
      else if (input.action === "cancel-now") {
        m["status"] = "ended";
        m["paid_through"] = day;
      }
      else {
        const letter = input.action === "record-cancel";
        if (letter && input.kind === "serious") {
          requests.push({ id: `REQ-${String(1000 + requests.length)}`, member: id, receivedAt: input.receivedAt, wishedOn: input.endsOn, fallbackAt: endsWhen(m), reason: input.reason, viaPage: false, state: "open", currency: "EUR" });
          return;
        }
        cancelled.set(id, { by: letter ? "letter" : "staff", at: letter ? input.receivedAt : iso() });
        const end = endsWhen(m);
        m["status"] = "ending";
        m["paid_through"] = letter && input.endsOn !== null && input.endsOn > end ? input.endsOn : end < day ? day : end;
      }
    },
    requests: async () => {
      if (options.role !== "owner") throw new SaveRefused("FORBIDDEN");
      return requests.map((r) => ({ ...r, fallbackAt: r.fallbackAt ?? endsWhen(row("memberships", r.member)) }));
    },
    waitingRequests: async () => requests.filter((r) => r.state === "open" && reaches(keep.find("memberships", r.member)?.["location_id"])).length,
    decide: async (id, decision) => {
      const r = requests.find((x) => x.id === id)!;
      r.state = decision.accept ? "accepted" : "refused";
      const m = row("memberships", r.member);
      cancelled.set(r.member, { by: "page", at: r.receivedAt });
      const end = decision.accept ? (r.wishedOn ?? addDays(addMonths(`${today().slice(0, 7)}-01`, 1), -1)) : endsWhen(m);
      m["status"] = "ending";
      m["paid_through"] = end;
    },
    proof: door("proof", (id: string) => {
      const r = EXTRA.requests[id];
      if (r?.file == null || options.role !== "owner" || requests.find((x) => x.id === id)?.state !== "open") return null;
      return { name: r.file.name, at: at(r.file.at), closesAt: at(r.until), open: async () => new Blob(["A made-up file of the sample studio."], { type: "text/plain" }) };
    }),
    priceChanges: async () => {
      if (options.role !== "owner") throw new SaveRefused("FORBIDDEN");
      const c = extra.priceChange;
      return [{ plan: c.plan, from: c.from, to: c.to, on: c.on, askedAt: at(c.askedAt), answers: [...offers].map(([member, o]) => ({ member, person: o.person, answer: o.answer, askedAt: at(c.askedAt) })) }];
    },
    payments: async () => ({ on: true, online: true, services: ["stripe", "paypal", "gocardless"] }),
    sample: async () => ({ loaded: sampleIn }),
    setSample: async (on) => {
      sampleIn = on;
    },
    signOut: async () => undefined,
  };
  return { desk: all, follow, marked };
}
export const ALL_STAFF_DOORS = STAFF_DOOR_IDS;
