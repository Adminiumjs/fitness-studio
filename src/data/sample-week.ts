/**
 * The days after the Thursday the sample studio is drawn on, so that whoever adds it on another day of the week finds
 * classes with people in them: bookings from the coming Monday on, a full class with two waiting on most evenings, a late
 * cancel a day, and the memberships that renew meanwhile. Made from the studio's own members by a fixed rule, no chance.
 *
 * Each is written with the moment it happened, and the sample leaves out what has not happened yet (`sample.ts`).
 */
import data from "./studio.json" with { type: "json" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;
const list = (name: string) => (data as unknown as Record<string, Loose[]>)[name]!;
const DAY = 1440;
const toMinutes = (moment: string) => Date.parse(`${moment.replace(" ", "T")}:00Z`) / 60_000;
const moment = (minutes: number) => new Date(Math.floor(minutes) * 60_000).toISOString().slice(0, 16).replace("T", " ");
const addDays = (date: string, n: number) => moment(toMinutes(`${date} 00:00`) + n * DAY).slice(0, 10);
const addMonths = (date: string, n: number) => {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, new Date(Date.UTC(y, m + n, 0)).getUTCDate()))).toISOString().slice(0, 10);
};

/** How many come to a class on each day of that week, and the evening class that fills up. */
const WEEK: Record<string, { each: number; full?: string }> = {
  "2026-10-19": { each: 6, full: "s1019-1800-ref" },
  "2026-10-20": { each: 6, full: "s1020-1900-ref" },
  "2026-10-21": { each: 7, full: "s1021-1800-ref" },
  "2026-10-22": { each: 5, full: "s1022-1800-ref" },
  "2026-10-23": { each: 3 },
  "2026-10-24": { each: 3 },
  "2026-10-25": { each: 3 },
};
/** One late cancel a day: its class, and when. */
const LATE: [session: string, at: string][] = [
  ["s1016-1800-alster", "2026-10-16 10:20"],
  ["s1017-1130-alster", "2026-10-17 08:15"],
  ["s1018-1800-elbe", "2026-10-18 11:05"],
  ["s1019-1900-elbe", "2026-10-19 09:40"],
  ["s1020-1930-elbe", "2026-10-20 12:30"],
  ["s1021-1830-elbe", "2026-10-21 08:50"],
];

export interface WeekAfter { bookings: Loose[]; waitingList: Loose[]; strikes: Loose[]; fees: Loose[]; money: Loose[] }

function make(): WeekAfter {
  const out: WeekAfter = { bookings: [], waitingList: [], strikes: [], fees: [], money: [] };
  const sessions = new Map(list("sessions").map((s) => [String(s["id"]), s]));
  const classes = new Set(list("classTypes").filter((t) => t["kind"] === "class").map((t) => t["id"]));
  const known = list("bookings").filter((b) => !["cancelled"].includes(b["state"]));
  /** Who is in a class on a day already: nobody comes twice. */
  const busy = new Set(known.map((b) => `${b["person"]} ${sessions.get(b["session"])!["date"]}`));
  const inOctober = new Map<string, number>();
  for (const b of known) if (String(sessions.get(b["session"])!["date"]).startsWith("2026-10")) inOctober.set(b["person"], (inOctober.get(b["person"]) ?? 0) + 1);
  // The people the boards tell a story about are left as they are drawn: these have a surname in their key.
  const members = list("memberships").filter((m) => m["state"] === "active" && m["endsOn"] === undefined && m["member"] === m["payer"] && /-/.test(m["member"]) && ["unlimited-12", "flex-unlimited", "eight-a-month"].includes(m["plan"]) && String(m["since"]) < "2026-10-01");
  const blocked = new Set([...list("strikes"), ...list("owed")].map((s) => s["person"]));
  const pool = members.filter((m) => !blocked.has(m["member"]));
  let turn = 0;
  const next = (day: string, place: string): Loose => {
    for (const wanted of [place, null]) {
      for (let i = 0; i < pool.length; i += 1) {
        const m = pool[(turn + i) % pool.length]!;
        const who = String(m["member"]);
        if ((wanted !== null && m["location"] !== wanted) || busy.has(`${who} ${day}`) || (m["plan"] === "eight-a-month" && (inOctober.get(who) ?? 0) >= 8)) continue;
        turn = (turn + i + 1) % pool.length;
        busy.add(`${who} ${day}`);
        inOctober.set(who, (inOctober.get(who) ?? 0) + 1);
        return m;
      }
    }
    throw new Error(`nobody is left to come on ${day}`);
  };
  const placeOf = (s: Loose) => String(list("rooms").find((r) => r["id"] === s["room"])!["location"]);
  const book = (s: Loose, m: Loose, madeAt: string, more: Loose = {}) => {
    const b = { id: `w${String(out.bookings.length + 1).padStart(4, "0")}`, session: s["id"], person: m["member"], way: "membership", holdingRef: m["id"], holder: m["payer"], state: "booked", channel: "online", madeBy: m["member"], madeAt, ...more };
    out.bookings.push(b);
    return b;
  };

  for (const [session, at] of LATE) {
    const s = sessions.get(session)!;
    const m = next(s["date"], placeOf(s));
    // Booked no earlier than that Thursday evening: the studio as it is drawn knows nothing of them.
    const b = book(s, m, moment(Math.max(toMinutes(s["membersOpenAt"]) + 460, toMinutes("2026-10-15 17:20"))), { state: "late_cancelled", cancelledAt: at });
    out.strikes.push({ person: m["member"], booking: b.id, kind: "late_cancel", at });
    out.fees.push({ id: `fw-${b.id}`, booking: b.id, person: m["member"], amount: data.studio.fee.amount, madeAt: at, waiveUntil: `${addDays(s["date"], 1)} ${String(s["end"])}`, wordsVersion: "F1", state: "in_waive_window", letGoBy: "emre" });
  }
  for (const s of list("sessions")) {
    const day = WEEK[String(s["date"])];
    if (day === undefined || !classes.has(s["classType"]) || s["state"] !== "planned") continue;
    const full = day.full === s["id"];
    const n = full ? Number(s["places"]) : day.each;
    const opens = toMinutes(s["membersOpenAt"]);
    // Most book soon after booking opens, the last ones a few hours before. A full class is full by the next morning.
    const span = full ? 0.8 * DAY : Math.min(3.5 * DAY, toMinutes(`${String(s["date"])} ${String(s["start"])}`) - 180 - opens);
    const picks = s["room"] === "R-REF";
    for (let k = 0; k < n; k += 1) {
      const m = next(s["date"], placeOf(s));
      // The places kept for the desk are booked there.
      const atDesk = full && k >= Number(s["onlineCap"] ?? s["places"]);
      book(s, m, moment(opens + 3 + span * ((k + 1) / n) ** 2), { ...(picks ? { spot: `R${String(((k * 7) % 10) + 1)}` } : {}), ...(atDesk ? { channel: "desk", madeBy: placeOf(s) === "L1" ? "mia" : "emre" } : {}) });
    }
    if (full) for (const hours of [22, 27]) out.waitingList.push({ session: s["id"], person: next(s["date"], placeOf(s))["member"], joinedAt: moment(opens + hours * 60), state: "waiting" });
  }
  return out;
}

/** The memberships that renew in the week after that Thursday: the day, and the end of what is paid then. */
export interface Renewal { membership: string; at: string; through: string }
function renewals(): { renewals: Renewal[]; money: Loose[] } {
  const found: Renewal[] = [];
  const money: Loose[] = [];
  for (const m of list("memberships")) {
    if (m["state"] !== "active" || m["endsOn"] !== undefined || m["paidThrough"] === undefined || m["paidThrough"] < "2026-10-15" || m["paidThrough"] > "2026-10-21") continue;
    const day = addDays(m["paidThrough"], 1);
    const at = `${day} 04:10`;
    const last = list("money").filter((x) => x["ref"] === m["id"] && x["product"] === "membership" && ["renewal", "sale"].includes(x["kind"])).at(-1);
    found.push({ membership: m["id"], at, through: addDays(addMonths(day, 1), -1) });
    money.push({ id: `ew-${String(m["id"])}`, at, kind: "renewal", product: "membership", ref: m["id"], payer: m["payer"], provider: m["provider"] ?? "Stripe", location: m["location"], gross: m["price"], fee: last?.["kind"] === "renewal" ? last["fee"] : undefined });
  }
  return { renewals: found, money };
}

const renewed = renewals();
export const WEEK_AFTER: WeekAfter = { ...make(), money: renewed.money };
export const RENEWALS: ReadonlyMap<string, Renewal> = new Map(renewed.renewals.map((r) => [r.membership, r]));
