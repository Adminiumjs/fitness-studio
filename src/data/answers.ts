/**
 * The shapes Adminium's booking door answers with, and how the screens read them. One place, so a shape that
 * changes changes here. The doors themselves are called in `live.ts`, once they are there (`doors.ts`).
 */
import type { BookLine } from "@adminiumjs/public-client";

import { addDays } from "../i18n/format.ts";
import { DoorError } from "./raw.ts";
import type { BookAnswer, CancelAnswer, Holding, House, LateCost, Moment, PackProduct, Refusal, RulesText, Session, Spot, Way } from "./port.ts";

/** Why a booking is refused, by Adminium's word for it, with what goes with the word. */
export interface SheetRefusal {
  reason: string;
  params: Record<string, unknown>;
}
export interface SheetLoss {
  kind: "credit" | "count" | "price" | null;
  mark: boolean;
  fee: string | null;
}
export interface SheetBooking {
  id: string;
  state: string;
  way: Way | null;
  /** The plan's or the pack's name. */
  name: string | null;
  spot: string | null;
  freeUntil: string;
  /** A cancel now is late, and costs `loses`. */
  late: boolean;
  loses: SheetLoss;
}
export interface SheetWay {
  way: Way;
  id: string | null;
  name?: string;
  canBook: boolean;
  reason?: string;
  params?: Record<string, unknown>;
  left?: number;
  of?: number | null;
  until?: string | null;
  /** Classes used this week or month, of how many (null: no limit), and the day it is counted anew. */
  used?: { per: "week" | "month"; count: number; of: number | null; resets: string | null };
  price?: string | null;
}
/** What the sheet of one class says for one person (`GET /public/book/<bookings>/<class>`). */
export interface Sheet {
  session: string;
  state: "open" | "soon" | "full" | "started" | "closed";
  opensAt: string | null;
  refusal: SheetRefusal | null;
  booking: SheetBooking | null;
  back: { way: Way | null } | null;
  ways: SheetWay[];
  rules: { signed: boolean };
  /** By the spots' keys. */
  spots: { taken: string[]; out: { id: string; until: string | null }[] } | null;
  cancel: { freeUntil: string; fee: string | null };
  /** Whether they may buy for themself; `ask-born`: once their date of birth is known. */
  buys: "yes" | "no" | "ask-born";
  /** The waiting list: `until` is the last moment at which a freed place still books somebody. */
  list?: BookLine | null;
  /** Whether an intro offer is for them; null: none is sold. */
  newcomer?: boolean | null;
}

const amount = (v: string | null | undefined): number | null => (v === null || v === undefined || v === "" ? null : Number(v));
const day = (v: string): string => v.slice(0, 10);

/** What the screens know beside the sheet: the class, the person's age then, the room's spots, what is sold. */
export interface Around {
  session: Session;
  house: House;
  age: number | null;
  spots: { id: string; name: string; row: number; col: number; kind: Spot["kind"] }[];
  /** Another class of theirs, by its id, for "you are already booked then". */
  other: (id: string) => Session | null;
  rules: RulesText | null;
  /** The studio's intro offer, where it sells one. */
  intro: PackProduct | null;
  /** Adminium's clock, in milliseconds. */
  now: number;
}

/** A refusal in the screens' words; one the page has no words for says to ask the studio. */
export function refusalOf(r: SheetRefusal, around: Pick<Around, "session" | "house" | "age" | "other">, plan = ""): Refusal {
  const type = around.house.types.find((t) => t.id === around.session.typeId);
  const said = (key: string): string | null => { const v = r.params[key]; return typeof v === "string" && v !== "" ? v : null; };
  switch (r.reason) {
    case "full":
      return { why: "full" };
    case "opens":
      return { why: "not-open", opensAt: said("at") ?? around.session.opensAt ?? around.session.startsAt, membersOpenAt: around.session.membersOpenAt };
    case "blocked": {
      const until = said("until");
      return until === null ? { why: "ask" } : { why: "blocked", until };
    }
    case "owes":
      return { why: "owes", amount: amount(said("amount")) };
    case "age":
      return { why: "age", from: type?.ageFrom ?? null, to: type?.ageTo ?? null, age: around.age };
    case "age-unknown":
      return { why: "born" };
    case "booked":
      return { why: "already" };
    case "overlap": {
      const other = said("session") === null ? null : around.other(said("session")!);
      if (other === null) return { why: "ask" };
      return { why: "same-time", title: other.title, startsAt: other.startsAt, endsAt: other.endsAt, room: around.house.rooms.find((x) => x.id === other.roomId)?.name ?? "" };
    }
    case "started":
    case "closed":
      return { why: "over" };
    case "pack":
    case "ends":
      return { why: "gone" };
    case "paying":
      return { why: "paying" };
    case "week":
    case "month":
      return { why: "limit", per: r.reason, of: Number(r.params["of"] ?? 0), again: day(said("resets") ?? around.session.startsAt) };
    case "starts": {
      const on = said("at");
      return on === null ? { why: "ask" } : { why: "scheduled", plan, startsOn: day(on) };
    }
    default:
      return { why: "ask" };
  }
}

export function answerOf(sheet: Sheet, around: Around, forId: string | null, dropInId: string | null): BookAnswer {
  const fee = amount(sheet.cancel.fee);
  const late = (way: Way): LateCost => (way === "pack" ? { kind: "credit" } : way === "single" ? { kind: "price" } : way === "membership" && fee !== null ? { kind: "fee", amount: fee } : { kind: "nothing" });
  const holdings = sheet.ways.flatMap((w): Holding[] =>
    w.canBook && (w.way === "pack" || w.way === "membership") && w.id !== null
      ? [{ key: w.id, way: w.way, name: w.name ?? "", left: w.left ?? null, until: w.until == null ? null : day(w.until), used: w.used === undefined ? null : { count: w.used.count, of: w.used.of, per: w.used.per }, late: late(w.way) }]
      : [],
  );
  // The house rules come first and by themselves: what stands behind them is asked again once they are signed.
  const stop = sheet.refusal?.reason === "rules" ? null : sheet.refusal;
  const single = sheet.ways.find((w) => w.way === "single" && w.canBook);
  // Asked on a full class too: a place that frees is offered to buy only to somebody whose age is known.
  const askBorn = holdings.length === 0 && (stop === null || stop.reason === "full") && sheet.buys === "ask-born" && sheet.ways.some((w) => w.way === "single" && w.reason === "age-unknown");
  const bookable = stop === null && (!sheet.rules.signed || holdings.length > 0 || single !== undefined || askBorn || sheet.ways.some((w) => w.way === "free" && w.canBook));
  // Something of theirs that doesn't pay for this class, and why: said beside what can be bought.
  const stopped = holdings.length > 0 ? undefined : sheet.ways.find((w) => !w.canBook && w.reason !== undefined && ["starts", "week", "month"].includes(w.reason));
  const refusal = stop !== null ? refusalOf(stop, around) : stopped !== undefined ? refusalOf({ reason: stopped.reason!, params: stopped.params ?? {} }, around, stopped.name) : null;
  const waitable = sheet.list?.on === true && sheet.list.until !== null && sheet.list.me === null && sheet.state === "full" && (stop === null || stop.reason === "full");
  const until = sheet.cancel.freeUntil;
  return {
    sessionId: sheet.session,
    forId,
    may: waitable ? "wait" : bookable ? "book" : "no",
    refusal: waitable ? { why: "full" } : (refusal ?? (bookable ? null : sheet.state === "full" ? { why: "full" } : { why: "ask" })),
    holdings,
    spots: sheet.spots === null ? null : around.spots.map((s): Spot => { const out = sheet.spots!.out.find((o) => o.id === s.id); return { ...s, state: out !== undefined ? "off" : sheet.spots!.taken.includes(s.id) ? "taken" : "free", backOn: out?.until == null ? null : addDays(day(out.until), 1) }; }),
    cancel: { until, free: !isPast(until, around.now) },
    buy: { intro: sheet.newcomer === true && holdings.length === 0 && sheet.buys === "yes" && around.house.types.find((t) => t.id === around.session.typeId)?.kind === "class" ? around.intro : null, dropIn: single === undefined || dropInId === null || sheet.buys !== "yes" ? null : { id: dropInId, name: around.house.types.find((t) => t.id === around.session.typeId)?.dropIn?.name ?? "", price: amount(single.price) ?? 0, deskOnly: false } },
    askBorn,
    rules: sheet.rules.signed ? null : around.rules,
    list: sheet.list == null || !sheet.list.on || sheet.list.until === null ? null : { waiting: sheet.list.waiting, position: sheet.list.me?.position ?? sheet.list.waiting + 1, cutoffAt: sheet.list.until, freeUntil: null },
  };
}

/**
 * What a cancel costs now, from the same sheet. The flat fee is the booking's own (`late_fee`): never more than they were told
 * when they booked, whatever the class says since.
 */
export function cancelOf(sheet: Sheet, lateFee: number | null): CancelAnswer | null {
  const b = sheet.booking;
  if (b === null) return null;
  const fee = b.late && b.way === "membership" && lateFee !== null && lateFee > 0 ? lateFee : null;
  return {
    outcome: !b.late ? "free" : b.loses.kind === "credit" ? "late-credit" : b.loses.kind === "price" ? "late-price" : fee !== null ? "late-fee" : "late-nothing",
    way: b.way ?? "free", used: b.name, fee, until: b.freeUntil, excusable: b.late && b.way === "membership" && fee !== null,
  };
}

/** The refusal in an error of the booking door, or null for another error. */
export function refusedWith(error: unknown): SheetRefusal | null {
  if (!(error instanceof DoorError) || error.code !== "PUBLIC_BOOK_REFUSED") return null;
  const { reason, ...params } = error.details as Record<string, unknown>;
  return typeof reason === "string" ? { reason, params } : null;
}

export const isPast = (moment: Moment | null, now: number): boolean => moment !== null && Date.parse(moment) <= now;

/**
 * Of packs that were paid for and that Offers no longer names, those it cannot have counted down: fewer classes were booked
 * with a pack than theirs hold, the oldest used first. A made-up studio's are such, whose purchases are written down as
 * history. They read as bought, with nothing said of what is left. Whose bookings can't be read is taken at Offers' word.
 */
export function uncounted(packs: readonly { id: string; for: string; classes: number; boughtAt: string }[], spent: ReadonlyMap<string, number>): Set<string> {
  const out = new Set<string>();
  const rest = new Map(spent);
  for (const p of [...packs].sort((a, b) => a.boughtAt.localeCompare(b.boughtAt))) {
    const left = rest.get(p.for) ?? Infinity;
    if (left >= p.classes) rest.set(p.for, left - p.classes);
    else {
      out.add(p.id);
      rest.set(p.for, 0);
    }
  }
  return out;
}
