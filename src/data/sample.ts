/**
 * The sample studio an operator adds from Adminium: `seeds/fitness-studio.sample.json`, in the `adminium.sample/1` format.
 *
 * Hafenlicht Studio is made up: yoga, pilates and barre in Hamburg, at Ottensen and Winterhude. Its rows are read from
 * `studio.json`, and what Adminium would work out on them is worked out from the manifest's own rules (`worked.ts`).
 * `buildSample()` is pure: the committed bundle is compared with a fresh build byte for byte.
 *
 * TIME. The studio is drawn on Thursday 15 October 2026 at 15:40. Every date is written as days from that Thursday, counted
 * from the bundle's week anchor, so a sample added on any day keeps each date's weekday. Birth dates are written as dates.
 *
 * LEFT OUT, because no sample may hold them: the request for a serious reason and its proof, health answers. And the packs
 * themselves: Offers keeps them, so the orders that bought them are here and a booking says it was paid by one.
 *
 * Every address is on example.com, which Adminium never sends to.
 */
import { TABLES } from "../manifest/tables.ts";
import { EXTRA } from "./sample-extra.ts";
import data from "./studio.json" with { type: "json" };
import { link, linked, workOut, type Cell, type Row, type Rows } from "./worked.ts";

export const SAMPLE_FORMAT = "adminium.sample/1";
export const SAMPLE_FILE = "seeds/fitness-studio.sample.json";
/** Thursday 15 October 2026, 15:40 in Hamburg (13:40 UTC, summer time). */
export const SAMPLE_MOMENT = Date.UTC(2026, 9, 15, 13, 40);
export const SAMPLE_ZONE = "Europe/Berlin";
const TODAY = "2026-10-15";
const A_YEAR_BACK = "2025-10-20 10:00";

type Value = Cell | Record<string, unknown>;
export type SampleRow = Record<string, Value>;
export interface SampleTable { ref: string; rows: SampleRow[] }
export interface SampleBundle { format: typeof SAMPLE_FORMAT; app: "fitness"; weekAnchor: "thu"; assets: Record<string, never>; tables: SampleTable[] }

/** A row as the file has it: a field that does not hold is left out of it. The tests hold what is built from it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;
const list = (name: string) => (data as unknown as Record<string, Loose[]>)[name]!;

// ── people who work there ───────────────────────────────────────────────────

const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").toLowerCase();
const STAFF = list("staff") as { id: string; name: string; role: string; locations: string[] | "all"; teaches?: string; since?: string }[];
const staffName = (key: string | undefined) => STAFF.find((s) => s.id === key)?.name ?? null;
/** The staff the sample makes: people who cannot sign in, each with a role of the app. The owner is the install's own admin. */
export function samplePeople(): { key: string; name: string; email: string; role: string }[] {
  return STAFF.filter((s) => s.role !== "owner").map((s) => ({ key: s.id, name: s.name, email: `${fold(s.name).split(" ").join(".")}@example.com`, role: s.role }));
}
const STAFF_KEYS = new Set(samplePeople().map((p) => p.key));

// ── small helpers ───────────────────────────────────────────────────────────

const euros = (c: number | undefined): number => (c ?? 0) / 100;
const day = (moment: string) => moment.slice(0, 10);
const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const addMonths = (date: string, n: number) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
};
/** Hours on the wall clock, which is what a studio's rule means by "48 hours after". */
const plusHours = (moment: string, hours: number) => new Date(Date.parse(`${moment.replace(" ", "T")}:00Z`) + hours * 3_600_000).toISOString().slice(0, 16).replace("T", " ");
const kebab = (text: string) => fold(text).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const place = (id: string) => link(`location:${id}`);
const person = (id: string) => link(`person:${id}`);

function build(): Rows {
  const rows: Rows = new Map();
  const add = (table: string, row: Record<string, Cell | undefined>, label?: string) => {
    const kept: Row = {};
    if (label !== undefined) kept["@label"] = label;
    for (const [k, v] of Object.entries(row)) if (v !== undefined && v !== null) kept[k] = v;
    if (!rows.has(table)) rows.set(table, []);
    rows.get(table)!.push(kept);
  };
  const studio = data.studio;

  add("settings", {
    studio_name: studio.name, legal_name: studio.legalEntity, mark: "HS", tagline: "Yoga, pilates and barre in Hamburg", country: "DE", address: "Bahrenfelder Str. 1, 22765 Hamburg",
    email: studio.email, phone: studio.phone, currency: studio.currency, vat_rate: studio.vat, legal_profile: "de", consent_age: studio.consentAge, sells_eu: true,
    opening: "weekly", release_day: "sun", release_time: studio.release.time, members_earlier_hours: studio.release.membersEarlierHours, weeks_ahead: studio.weeksAhead,
    cancel_hours: studio.cancelCutoffHours, no_show_minutes: studio.noShowAfterMinutes, list_cutoff_hours: studio.listCutoffHours, claim_minutes: studio.claimMinutes,
    promoted_free_minutes: studio.promotedFreeCancelMinutesBefore, quiet_from: "22:00", quiet_to: "07:00",
    strikes_count: studio.strikes.count, strikes_days: studio.strikes.inDays, strikes_block_days: studio.strikes.blockDays,
    fee_on: true, fee_amount: euros(studio.fee.amount), typical_loss: euros(studio.fee.typicalLossAmount), typical_loss_note: "One mat class at the single price", fee_waive_hours: studio.fee.sendAfterHours,
    hand_bank: true, hand_till: true, hand_terminal: true, settle_hours: studio.payoutSettleHours, kiosk_on: true,
  });

  // ── the studio ──
  list("locations").forEach((l, i) => add("locations", { name: l["name"], address: l["address"], phone: l["phone"], email: l["email"], directions: l["directions"], position: i }, `location:${l["id"]}`));
  for (const s of STAFF) if (["manager", "desk", "kiosk"].includes(s.role)) for (const at of s.locations as string[]) add("location_staff", { location_id: place(at), user_id: `@${s.id}`, as: s.role });
  for (const d of list("devices")) add("devices", { name: d["name"], location_id: place(d["location"]), user_id: `@${d["user"]}`, last_seen_at: d["lastSeen"] }, `device:${d["id"]}`);
  list("rooms").forEach((r, i) => add("rooms", { location_id: place(r["location"]), name: r["name"], places: r["places"], pick_spot: r["spots"] ?? false, position: i }, `room:${r["id"]}`));
  for (const s of list("spots")) add("spots", { room_id: link(`room:${s["room"]}`), name: s["n"], number: Number(s["n"].slice(1)), row: s["row"], col: s["col"], kind: s["kind"] }, `spot:${s["n"]}`);
  for (const b of list("spotBlocks")) add("spot_blocks", { created_at: b["at"], spot_id: link(`spot:${b["spot"]}`), from_on: b["from"], until_on: addDays(b["until"], -1), reason: b["why"], made_by: staffName(b["by"]) });

  const GROUPS: [string, string][] = [["every", "Every class"], ["reformer", "Reformer"], ["mat", "Mat, yoga and barre"], ["children", "Children"], ["private", "Privates"]];
  GROUPS.forEach(([id, name], i) => add("class_groups", { name, position: i }, `group:${id}`));
  list("dropIns").forEach((d, i) => add("drop_ins", { name: d["name"], price: euros(d["price"]), desk_only: d["deskOnly"] ?? false, position: i }, `price:${d["id"]}`));
  const groupOf = (t: Loose) => (t["kind"] === "children" ? "children" : t["kind"] === "private" ? "private" : t["dropIn"] === "drop-reformer" ? "reformer" : "mat");
  list("classTypes").forEach((t, i) =>
    add("class_types", {
      name: t["name"], kind: t["kind"] === "children" ? "kids" : t["kind"], level: t["level"], minutes: t["minutes"], icon: t["icon"], about: t["about"], bring: t["bring"],
      group_id: link(`group:${groupOf(t)}`), wide_group_id: t["kind"] === "class" ? link("group:every") : undefined, drop_in_id: t["dropIn"] === undefined ? undefined : link(`price:${t["dropIn"]}`),
      age_from: t["ageRange"]?.[0], age_to: t["ageRange"]?.[1], places: t["places"],
      kept_for_walk_ins: t["onlineCapBelowPlaces"], list_on: t["kind"] === "class", position: i,
    }, `type:${t["id"]}`));

  // ── instructors and what they are paid ──
  const pay = list("payRules") as { instructor: string; payee?: string; base?: number; perHead?: number; above?: number; flat?: number; tiers?: { from: number; amount: number }[]; selfBilling?: boolean; smallTrader?: boolean; employed?: boolean; missing?: boolean }[];
  for (const p of pay) if (p.tiers !== undefined) {
    add("pay_scales", { name: "By heads: 1, 9 and 15 people" }, `scale:${p.instructor}`);
    for (const t of p.tiers) add("pay_steps", { scale_id: link(`scale:${p.instructor}`), from_heads: t.from, amount: euros(t.amount) }, `step:${p.instructor}:${String(t.from)}`);
  }
  const FLAT = "Flat, €35 a class";
  const ruleName = (p: (typeof pay)[number]) => (p.flat === 3500 ? FLAT : `${staffName(p.instructor)!}'s`);
  const rulesMade = new Set<string>();
  for (const p of pay) {
    if (p.missing === true || rulesMade.has(ruleName(p))) continue;
    rulesMade.add(ruleName(p));
    add("pay_rules", { name: ruleName(p), basis: p.tiers === undefined ? "base" : "scale", base: euros(p.base ?? p.flat), per_head: euros(p.perHead), above: p.above ?? 0, scale_id: p.tiers === undefined ? undefined : link(`scale:${p.instructor}`) }, `pay:${kebab(ruleName(p))}`);
  }
  STAFF.filter((s) => s.role === "instructor").forEach((s, i) => {
    const p = pay.find((one) => one.instructor === s.id);
    add("instructors", {
      name: s.name, user_id: `@${s.id}`, teaches: s.teaches, since_on: s.since, position: i, payee_code: p?.employed === true ? undefined : p?.payee,
      pay_rule_id: p === undefined || p.missing === true ? undefined : link(`pay:${kebab(ruleName(p))}`), employed: p?.employed ?? false, self_billing: p?.selfBilling ?? false, small_trader: p?.smallTrader ?? false,
    }, `instructor:${s.id}`);
    for (const at of s.locations as string[]) add("instructor_locations", { instructor_id: link(`instructor:${s.id}`), location_id: place(at) });
  });
  for (const t of list("classTypes")) for (const who of t["teachers"] ?? []) add("class_type_instructors", { class_type_id: link(`type:${t["id"]}`), instructor_id: link(`instructor:${who}`) });

  const RULES = [
    "Please arrive 10 minutes before class. Once class has started we don't let anyone in, out of respect for the group.",
    "Wear grip socks in the Reformer Room.",
    "Phones stay in the locker or silent in your bag.",
    "Wipe down your reformer and mat after class.",
    "Tell the instructor before class if something limits you.",
  ];
  // The first version is more than a year back: only the last two are in.
  add("house_rules", { version: 2, body: RULES.slice(0, 4).join("\n"), state: "replaced", created_at: "2026-01-15 09:00", published_at: "2026-01-15 09:00" }, "rules:2");
  add("house_rules", { version: 3, body: RULES.join("\n"), state: "current", created_at: "2026-10-01 09:00", published_at: "2026-10-01 09:00" }, "rules:3");

  // ── members, guardians, children ──
  const block = (data.blocks as unknown as { person: string; until: string }[])[0]!;
  for (const p of list("people"))
    add("people", {
      name: p["name"], email: p["email"], phone: p["phone"], born_on: p["born"], home_location_id: place(p["home"]), language: "en-US",
      made_by: p["createdBy"] === undefined ? "self" : "guardian", created_at: p["createdAt"] ?? "2026-08-31 09:00", blocked_until: p["id"] === block.person ? `${block.until} 00:00` : undefined,
    }, `person:${p["id"]}`);
  for (const l of list("guardianLinks"))
    add("guardian_links", { created_at: l["since"], guardian_id: person(l["guardian"]), child_id: person(l["child"]), state: "active", started_by: "guardian", guardian_proved_at: l["since"], desk_confirmed_at: l["since"], desk_confirmed_by: "Emre Aydın", desk_check: "Asked at the desk" }, `guardian:${l["guardian"]}:${l["child"]}`);
  for (const s of list("signatures"))
    if (s["version"] >= 2) add("rule_signatures", { person_id: person(s["person"]), rules_id: link(`rules:${String(s["version"])}`), typed_name: s["typedName"], given_by_id: s["givenBy"] === undefined ? undefined : person(s["givenBy"]), where: "online", signed_at: s["at"] });
  for (const n of list("notes")) add("notes", { created_at: n["at"], person_id: person(n["person"]), body: n["text"], written_by: staffName(n["by"]) });

  // ── the timetable ──
  for (const s of list("slots"))
    add("timetable_slots", {
      created_at: `${s["validFrom"] > TODAY ? "2026-10-08" : s["validFrom"]} 09:00`, class_type_id: link(`type:${s["classType"]}`), room_id: link(`room:${s["room"]}`), instructor_id: link(`instructor:${s["instructor"]}`),
      weekday: s["weekday"].toLowerCase(), starts: s["start"], minutes: s["minutes"], places: s["places"], from_on: s["validFrom"], made_by: staffName(s["addedBy"]),
    }, `slot:${s["id"]}`);
  for (const c of list("closures")) add("closures", { created_at: "2026-10-05 10:00", location_id: c["location"] === "all" ? undefined : place(c["location"]), everywhere: c["location"] === "all", from_on: c["from"], to_on: c["to"], reason: c["reason"], made_by: staffName(c["by"]) });
  const fee = euros(studio.fee.amount);
  const slotIds = new Set(list("slots").map((s) => s["id"]));
  const agesOf = new Map(list("classTypes").map((t) => [String(t["id"]), t["ageRange"] as [number, number] | undefined]));
  for (const s of list("sessions")) {
    const changed = (s["changed"] ?? []) as string[];
    const settled = s["state"] === "settled";
    add("sessions", {
      created_at: `${addDays(s["date"], -28)} 03:00`, slot_id: s["slot"] !== undefined && slotIds.has(s["slot"]) ? link(`slot:${s["slot"]}`) : undefined, slot_on: s["slot"] === undefined ? undefined : s["date"],
      class_type_id: link(`type:${s["classType"]}`), age_from: agesOf.get(String(s["classType"]))?.[0], age_to: agesOf.get(String(s["classType"]))?.[1], room_id: link(`room:${s["room"]}`), instructor_id: link(`instructor:${s["instructor"]}`), usual_instructor_id: s["originalInstructor"] === undefined ? undefined : link(`instructor:${s["originalInstructor"]}`),
      starts_at: `${s["date"]} ${s["start"]}`, ends_at: `${s["date"]} ${s["end"]}`, places: s["places"], online_places: s["onlineCap"] ?? 0, opens_at: s["opensAt"], members_open_at: s["membersOpenAt"],
      cancel_until: s["cancelUntil"], list_cutoff_at: s["listCutoff"], list_on: s["listCutoff"] !== undefined, fee_applies: 1, fee_amount: fee,
      time_by_hand: changed.includes("time"), room_by_hand: changed.includes("room"), places_by_hand: changed.includes("places"), change_note: s["changedWhy"],
      state: s["state"], taught_at: settled || s["state"] === "taught" ? `${s["date"]} ${s["end"]}` : undefined, settles_at: plusHours(`${s["date"]} ${s["end"]}`, studio.payoutSettleHours),
      cancelled_at: s["cancelledAt"], cancelled_by: staffName(s["cancelledBy"]), currency: "EUR",
      heads_counted: s["heads"],
    }, `session:${s["id"]}`);
  }
  for (const r of list("refusals")) add("slot_refusals", { created_at: r["at"], slot_id: link(`slot:${r["slot"]}`), slot_on: r["date"], reason: "instructor", detail: r["reason"] });

  // ── plans and packs ──
  list("plans").forEach((p, i) => {
    const pause = p["memberPause"] as { perYear: number; minMonths: number; maxMonths: number; noticeDays: number; fee: number } | undefined;
    const chosen = Array.isArray(p["classTypes"]);
    add("membership_plans", {
      created_at: "2026-01-02 09:00", name: p["name"], price: euros(p["price"]), period: "month", joining_fee: p["joiningFee"] ? euros(p["joiningFee"]) : undefined, minimum_periods: p["minMonths"] || undefined,
      covers: chosen ? "chosen" : "all", everywhere: p["locations"] === "all", per_month: p["classesPerMonth"], guardians_only: p["guardiansOnly"] ?? false,
      pause_on: pause !== undefined, pauses_a_year: pause?.perYear, pause_min_periods: pause?.minMonths, pause_max_periods: pause?.maxMonths, pause_notice_days: pause?.noticeDays, pause_fee: pause === undefined ? undefined : euros(pause.fee), sort: i,
    }, `plan:${p["id"]}`);
    if (chosen) for (const t of p["classTypes"] as string[]) add("plan_class_types", { plan_id: link(`plan:${p["id"]}`), class_type_id: link(`type:${t}`) });
    if (Array.isArray(p["locations"])) for (const at of p["locations"] as string[]) add("plan_locations", { plan_id: link(`plan:${p["id"]}`), location_id: place(at) });
  });
  const VALID_DAYS: Record<number, number> = { 12: 365, 3: 92 };
  list("packs").forEach((p, i) => {
    const reformer = Array.isArray(p["classTypes"]);
    add("pack_products", {
      created_at: "2026-01-02 09:00", name: p["name"], price: euros(p["price"]), classes: p["classes"], valid_days: VALID_DAYS[p["validMonths"]], covers: reformer ? "category" : "type", group_id: link(`group:${reformer ? "reformer" : "every"}`),
      everywhere: !Array.isArray(p["locations"]), only_at: Array.isArray(p["locations"]) ? place(p["locations"][0]) : undefined, intro: p["intro"] ?? false, position: i,
    }, `pack:${p["id"]}`);
  });

  // ── memberships ──
  const MONEY = data.money as unknown as { id: string; at: string; kind: string; product: string; ref?: string; payer: string; provider?: string; way?: string; location: string; gross: number; fee?: number; joining?: number; receipt?: string; by?: string; returned?: true }[];
  const members = list("memberships");
  const memberIds = new Set(members.map((m) => m["id"]));
  for (const m of members) {
    // A sample's dates reach a year back: whoever joined earlier joined then.
    const since = m["since"] < A_YEAR_BACK ? A_YEAR_BACK : m["since"];
    const status = m["state"] === "active" && m["endsOn"] !== undefined ? "ending" : m["state"];
    add("memberships", {
      person_id: person(m["member"]), payer_id: m["payer"] === m["member"] ? undefined : person(m["payer"]), email: list("people").find((p) => p["id"] === m["payer"])!["email"], plan_id: link(`plan:${m["plan"]}`),
      status, paid_through: m["paidThrough"] ?? (m["endsOn"] as string | undefined) ?? (status === "past_due" ? "2026-10-01" : undefined), renews_at: status === "active" && m["paidThrough"] !== undefined ? `${addDays(m["paidThrough"], 1)} 04:10` : undefined,
      // Without a start of its own Adminium counts the minimum term from the day the sample was added.
      starts_at: EXTRA.starts[m["id"]] === undefined ? since : `${EXTRA.starts[m["id"]]!} 01:00`, ended_at: status === "ended" ? `${String(m["endsOn"] ?? day(since))} 23:59` : undefined,
      way: "provider", early_start: m["earlyStart"] ?? false, terms_accepted_at: since, joined_at: since, location_id: place(m["location"]), channel: "online",
    }, `member:${m["id"]}`);
    const pause = m["pause"] as { from: string; until: string; askedAt: string; fee: number } | undefined;
    if (pause !== undefined) add("pauses", { created_at: pause.askedAt, membership_id: link(`member:${m["id"]}`), from_on: pause.from, until_on: pause.until, asked_by: "member", fee: euros(pause.fee), state: "running" }, `pause:${m["id"]}`);
  }

  // ── money: each event of the studio's books, as the period, order, booking or fee it paid ──
  const method = (m: (typeof MONEY)[number]) => (m.provider !== undefined ? "online" : /bank/.test(m.way!) ? "bank" : /terminal/.test(m.way!) ? "card" : "till");
  const payment = (m: (typeof MONEY)[number], pays: Record<string, Cell>, more: Record<string, Cell | undefined> = {}, label = `payment:${m.id}`) =>
    add("payments", { created_at: m.at, ...pays, amount: euros(m.gross), currency: "EUR", vat_rate: studio.vat, method: method(m), till_receipt: m.receipt, paid_at: m.at, fee: m.fee === undefined ? undefined : euros(m.fee), provider: m.provider?.toLowerCase(), recorded_by: staffName(m.by), ...more }, label);
  const vouchers = list("vouchers");
  const bookings = list("bookings");
  const pending: (() => void)[] = [];
  const usesOf = (voucher: string) => bookings.filter((b) => b["holdingRef"] === voucher && ["attended", "no_show"].includes(b["state"])).length;
  for (const m of MONEY) {
    if (m.product === "membership" && (m.kind === "renewal" || m.kind === "sale")) {
      if (!memberIds.has(m.ref!)) continue;
      const from = day(m.at);
      const back = m.returned === true;
      const period = (id: string, kind: string, amount: number) =>
        add("membership_periods", { created_at: m.at, membership_id: link(`member:${m.ref!}`), plan_id: link(`plan:${members.find((one) => one["id"] === m.ref)!["plan"]}`), kind, starts_on: from, ends_on: kind === "fee" ? from : addDays(addMonths(from, 1), -1), amount: euros(amount), due: 0, state: back ? "refunded" : "paid" }, id);
      period(`period:${m.id}`, "period", m.gross - (m.joining ?? 0));
      pending.push(() => payment({ ...m, gross: m.gross - (m.joining ?? 0) }, { period_id: link(`period:${m.id}`) }, back ? { refunded: euros(m.gross) } : {}));
      if (m.joining !== undefined) {
        period(`period:${m.id}:fee`, "fee", m.joining);
        pending.push(() => payment({ ...m, gross: m.joining!, fee: undefined }, { period_id: link(`period:${m.id}:fee`) }, {}, `payment:${m.id}:fee`));
      }
    } else if (["pack", "intro"].includes(m.product) && m.kind === "sale") {
      const v = vouchers.find((one) => one["id"] === m.ref)!;
      const withdrawn = v["state"] === "ended";
      add("orders", {
        created_at: v["bought"], person_id: person(v["holder"]), proved: true, location_id: place(m.location), channel: v["inPerson"] === true ? "desk" : "online", prepared_by: staffName(v["soldBy"]), state: withdrawn ? "withdrawn" : "paid",
        vat_rate: studio.vat, currency: "EUR", paid_at: m.at, terms_accepted_at: v["bought"], paid_on: day(String(m.at)), usable_from: addDays(day(String(m.at)), 15), early_use: v["earlyUse"] ?? false, knows_used_up: v["earlyUse"] ?? false, classes_used: Number(v["usedEarlier"] ?? 0) + usesOf(v["id"]),
      }, `order:${v["id"]}`);
      add("order_lines", { order_id: link(`order:${v["id"]}`), kind: "pack", pack_product_id: link(`pack:${v["product"]}`), for_person_id: person(v["earmarkedFor"] ?? v["holder"]) });
      pending.push(() => payment(m, { order_id: link(`order:${v["id"]}`) }, withdrawn ? { refunded: euros(-MONEY.find((one) => one.kind === "refund" && one.ref === m.ref)!.gross) } : {}));
    } else if (m.product === "pause-fee") pending.push(() => payment(m, { pause_id: link(`pause:${m.ref!}`) }));
  }
  for (const o of list("orders")) {
    add("orders", { created_at: o["started"], person_id: person(o["person"]), proved: true, location_id: place(o["location"]), channel: "online", state: "lapsed", vat_rate: studio.vat, currency: "EUR", pay_until: plusHours(o["started"], 0.5) }, `order:${o["id"]}`);
    add("order_lines", { order_id: link(`order:${o["id"]}`), kind: "pack", pack_product_id: link(`pack:${o["what"]}`), for_person_id: person(o["person"]) });
  }

  // ── bookings ──
  const sessions = new Map(list("sessions").map((s) => [s["id"], s]));
  const checkIns = new Map(list("checkIns").map((c) => [c["booking"], c]));
  const typeOf = new Map(list("classTypes").map((t) => [t["id"], t]));
  const single = new Map(list("dropIns").map((d) => [d["id"], euros(d["price"])]));
  const PEOPLE_IDS = new Set(list("people").map((p) => p["id"]));
  for (const b of bookings) {
    const s = sessions.get(b["session"])!;
    const way = b["way"] === "drop-in" || b["way"] === "pay-link" ? "single" : b["way"];
    const listPrice = single.get(typeOf.get(s["classType"])!["dropIn"] ?? "") ?? 0;
    const state = b["byStudio"] === true ? "class_cancelled" : b["state"];
    const inBy = checkIns.get(b["id"]);
    const letIn = STAFF.find((one) => one.id === inBy?.["by"]);
    const held = memberIds.has(b["holdingRef"] ?? "") ? link(`member:${b["holdingRef"]}`) : undefined;
    add("bookings", {
      created_at: b["madeAt"], session_id: link(`session:${b["session"]}`), person_id: person(b["person"]), booked_by_id: person(PEOPLE_IDS.has(b["madeBy"]) ? b["madeBy"] : b["holder"]), payer_id: person(b["holder"]), way, membership_id: way === "membership" ? held : undefined,
      spot_id: b["spot"] === undefined ? undefined : link(`spot:${b["spot"]}`), state, channel: b["channel"], made_by: b["channel"] === "desk" ? staffName(b["madeBy"]) : undefined, booked_at: b["madeAt"], ended_at: b["cancelledAt"],
      promoted: b["promoted"] ?? false, promoted_free_until: b["promoted"] === true ? plusHours(`${s["date"]} ${s["start"]}`, -studio.promotedFreeCancelMinutesBefore / 60) : undefined, refilled: b["refilled"] ?? false, excused: b["excused"] ?? false,
      came_by: letIn === undefined ? undefined : letIn.role, came_at: inBy?.["at"], device_id: inBy?.["device"] === undefined ? undefined : link(`device:${inBy["device"]}`), let_in_by: letIn?.name,
      proved: true, line_discount: way === "pack" ? listPrice : undefined, discount: way === "pack" ? listPrice : undefined,
    }, `booking:${b["id"]}`);
    const paid = MONEY.find((m) => m.id === b["payment"]);
    if (paid !== undefined) pending.push(() => payment(paid, { booking_id: link(`booking:${b["id"]}`) }));
  }
  const LIST_STATES: Record<string, string> = { waiting: "waiting", offered: "offered", lapsed: "waiting", booked: "booked", closed: "closed" };
  // Nobody waits for a class that has been.
  const over = (session: unknown) => list("sessions").some((s) => s["id"] === session && String(s["date"]) < "2026-10-15");
  for (const w of list("waitingList"))
    add("waiting_list", { session_id: link(`session:${w["session"]}`), person_id: person(w["person"]), joined_at: w["joinedAt"], state: over(w["session"]) ? (w["state"] === "booked" ? "booked" : "closed") : LIST_STATES[w["state"]], offered_at: w["offeredAt"], offer_until: w["offerUntil"], lapsed_at: w["state"] === "lapsed" ? w["offerUntil"] : undefined, booking_id: w["booking"] === undefined ? undefined : link(`booking:${w["booking"]}`), why: w["why"] });
  for (const s of list("strikes")) add("strikes", { created_at: s["at"], booking_id: link(`booking:${s["booking"]}`), person_id: person(s["person"]), kind: s["kind"] === "late_cancel" ? "late_cancelled" : "no_show" });
  const FEE_STATES: Record<string, string> = { paid: "paid", unpaid: "unpaid", waived: "waived", in_waive_window: "waiting" };
  for (const f of list("fees")) {
    add("fees", { created_at: plusHours(f["waiveUntil"], -studio.fee.sendAfterHours), booking_id: link(`booking:${f["booking"]}`), payer_id: person(f["person"]), amount: euros(f["amount"]), waive_until: f["waiveUntil"], words_version: f["wordsVersion"], state: FEE_STATES[f["state"]], asked_at: f["sentAt"], paid_at: f["paidAt"], waived_at: f["waivedAt"], waived_by: staffName(f["waivedBy"]) }, `fee:${f["id"]}`);
    const paid = MONEY.find((m) => m.id === f["payment"]);
    if (paid !== undefined) pending.push(() => payment(paid, { fee_id: link(`fee:${f["id"]}`) }));
  }
  const returned = MONEY.find((m) => m.returned === true)!;
  for (const o of list("owed")) add("owed", { created_at: o["at"], person_id: person(o["person"]), period_id: link(`period:${returned.id}`), location_id: place(returned.location), had: euros(o["amount"]), bank_charge: euros(o["bankCharge"]), state: "unpaid", made_by: staffName(o["typedBy"]) });
  for (const write of pending) write();
  for (const m of MONEY.filter((one) => one.kind === "refund" || one.kind === "dispute")) {
    const of = MONEY.find((one) => one !== m && one.ref === m.ref && (m.kind === "refund" || one.returned === true))!;
    add("money_events", { created_at: m.at, payment_id: link(`payment:${of.id}`), ref: `sample-${m.id}`, kind: m.kind === "refund" ? "refund" : "dispute_lost", amount: euros(-m.gross), at: m.at, currency: "EUR", source: m.kind === "refund" ? "member" : "dispute" });
  }
  for (const w of list("withdrawals")) {
    const buyer = list("people").find((p) => p["id"] === w["person"])!;
    add("withdrawals", { created_at: w["received"], order_id: link(`order:${w["what"]}`), received_at: w["received"], refund_by: plusHours(w["received"], 336), kept: euros(MONEY.find((m) => m.ref === w["what"] && m.kind === "sale")!.gross - Number(w["refund"])), refund: euros(w["refund"]), name: buyer["name"], email: buyer["email"], language: "en-US", refunded_at: w["refundedAt"], state: "refunded" });
  }
  return rows;
}

/** The worked-out rows, before they are written as directives: what the tests and the contract read. */
export function sampleRows(): Rows {
  const rows = build();
  workOut(TABLES, rows);
  return rows;
}

/** Columns whose dates are real ones: a birthday is not "so many days ago". */
const PLAIN_DATES = new Set(["people.born_on"]);
const daysFrom = (date: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${TODAY}T00:00:00Z`)) / 86_400_000);
/** What Adminium hands out itself, whatever the sample says. */
const HANDED_OUT = ["code", "sequence", "format", "secondFactor"];

export function buildSample(): SampleBundle {
  const rows = sampleRows();
  const tables: SampleTable[] = [];
  const order = [...rows.keys()];
  for (const ref of order) {
    const table = TABLES.find((t) => t.ref === ref);
    if (table === undefined) throw new Error(`"${ref}" is not a table of the app`);
    const columns = new Map(table.columns.map((c) => [c.ref, c]));
    tables.push({
      ref,
      rows: rows.get(ref)!.map((row) => {
        const out: SampleRow = {};
        for (const [key, cell] of Object.entries(row)) {
          if (key === "@label") { out[key] = cell; continue; }
          const column = columns.get(key);
          if (column === undefined) throw new Error(`${ref} has no column "${key}"`);
          if (cell === null || HANDED_OUT.some((rule) => column.rules?.[rule] !== undefined)) continue;
          // What the column holds by itself is left out, but for a yes or no: Adminium settles a row on what it was given,
          // and a rule that asks whether a box is unticked would find it empty.
          if (cell === column.default && column.type !== "bool" && column.rules?.["formula"] === undefined && column.rules?.["rollup"] === undefined) continue;
          const to = linked(cell);
          if (to !== null) out[key] = { "@ref": to };
          else if (typeof cell === "string" && cell.startsWith("@") && STAFF_KEYS.has(cell.slice(1))) out[key] = { "@person": cell.slice(1) };
          else if (column.type === "timestamptz") out[key] = { "@day": daysFrom(day(cell as string)), "@week": true, "@time": (cell as string).slice(11, 16) };
          else if (column.type === "date" && !PLAIN_DATES.has(`${ref}.${key}`)) out[key] = { "@day": daysFrom(cell as string), "@week": true };
          else out[key] = cell;
        }
        return out;
      }),
    });
  }
  return { format: SAMPLE_FORMAT, app: "fitness", weekAnchor: "thu", assets: {}, tables };
}
