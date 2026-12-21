/**
 * The shapes Adminium's booking and pause doors answer with, and how the screens read them. One place, so a shape that
 * changes changes here. The doors themselves are called in `live.ts`, once they are there (`doors.ts`).
 */
import { DoorError } from "./raw.ts";
import type { BookAnswer, CancelAnswer, Holding, House, LateCost, Moment, PackProduct, Refusal, RulesText, Session, Spot, Way } from "./port.ts";

/** Why a booking is refused, by Adminium's word for it, with what goes with the word. */
export interface SheetRefusal {
  reason: string;
  until?: string;
  at?: string;
  session?: string;
  of?: number;
  resets?: string;
  amount?: string;
}
export interface SheetWay {
  way: Way;
  id?: string;
  name?: string;
  left?: number;
  of?: number;
  until?: string | null;
  uses?: number;
  limit?: { per: "week" | "month"; of: number; left: number; resets?: string };
  price?: string;
  currency?: string;
  canBook: boolean;
  reason?: string;
  at?: string;
}
/** What the sheet of one class says for one person (`GET /public/book/<bookings>/<class>`). */
export interface Sheet {
  session: string;
  state: "open" | "soon" | "full" | "started" | "closed";
  opensAt?: string | null;
  refusal: SheetRefusal | null;
  booking: { id: string; state: string; way: Way; spot: number | null; cancel: { freeUntil: string | null; late: boolean; loses: { kind: "credit" | "count" | "price" | null; mark?: boolean; fee?: string | null } | null } } | null;
  back: { way: Way } | null;
  ways: SheetWay[];
  newcomer: boolean;
  rules: { signed: boolean; id: string; version: number };
  spots: { taken: number[]; out: { number: number; until: string }[]; mine: number | null } | null;
  cancelRule: { freeUntil: string | null; fee: string | null } | null;
  list: { on: boolean; cutoff: string | null; waiting: number; position: number | null; uses: { way: Way; name: string } | null; offer: { until: string } | null } | null;
  for: { minor: boolean; mayBuy: boolean };
}
export interface PausePreview {
  from: string;
  until: string;
  fee: string | null;
  left: number;
  minimumEnds: string | null;
  minimumEndsAfter: string | null;
  quote: string;
}

const amount = (v: string | null | undefined): number | null => (v === null || v === undefined || v === "" ? null : Number(v));
const day = (v: string): string => v.slice(0, 10);

/** What the screens know beside the sheet: the class, the person's age then, the room's spots, what is sold. */
export interface Around {
  session: Session;
  house: House;
  age: number | null;
  spots: { id: string; number: number; name: string; row: number; col: number; kind: Spot["kind"] }[];
  intro: PackProduct | null;
  /** Another class of theirs, by its id, for "you are already booked then". */
  other: (id: string) => Session | null;
  rules: RulesText | null;
  /** Adminium's clock, in milliseconds. */
  now: number;
}

/** A refusal in the screens' words; one the page has no words for says to ask the studio. */
export function refusalOf(r: SheetRefusal, around: Pick<Around, "session" | "house" | "age" | "other">, ways: SheetWay[] = []): Refusal {
  const type = around.house.types.find((t) => t.id === around.session.typeId);
  const named = (reason: string) => ways.find((w) => w.reason === reason);
  switch (r.reason) {
    case "full":
      return { why: "full" };
    case "opens":
      return { why: "not-open", opensAt: r.at ?? around.session.opensAt ?? around.session.startsAt, membersOpenAt: around.session.membersOpenAt };
    case "blocked":
      return r.until === undefined ? { why: "ask" } : { why: "blocked", until: r.until };
    case "owes":
      return { why: "owes", amount: amount(r.amount) ?? 0 };
    case "age":
    case "age-unknown":
      return { why: "age", from: type?.ageFrom ?? null, to: type?.ageTo ?? null, age: around.age };
    case "booked":
      return { why: "already" };
    case "overlap": {
      const other = r.session === undefined ? null : around.other(r.session);
      if (other === null) return { why: "ask" };
      return { why: "same-time", title: other.title, startsAt: other.startsAt, endsAt: other.endsAt, room: around.house.rooms.find((x) => x.id === other.roomId)?.name ?? "" };
    }
    case "started":
    case "closed":
      return { why: "over" };
    case "week":
    case "month":
      return { why: "limit", per: r.reason, of: r.of ?? named(r.reason)?.limit?.of ?? 0, again: day(r.resets ?? named(r.reason)?.limit?.resets ?? around.session.startsAt) };
    case "starts": {
      const w = named("starts");
      const on = r.at ?? w?.at;
      return on === undefined ? { why: "ask" } : { why: "scheduled", plan: w?.name ?? "", startsOn: day(on) };
    }
    default:
      return { why: "ask" };
  }
}

export function answerOf(sheet: Sheet, around: Around, forId: string | null, dropInId: string | null): BookAnswer {
  const fee = amount(sheet.cancelRule?.fee);
  const late = (way: Way): LateCost => (way === "pack" ? { kind: "credit" } : way === "single" ? { kind: "price" } : way === "membership" && fee !== null ? { kind: "fee", amount: fee } : { kind: "nothing" });
  const holdings = sheet.ways.flatMap((w): Holding[] =>
    w.canBook && (w.way === "pack" || w.way === "membership") && w.id !== undefined
      ? [{ key: w.id, way: w.way, name: w.name ?? "", left: w.left ?? null, until: w.until == null ? null : day(w.until), used: w.limit === undefined ? null : { count: w.limit.of - w.limit.left, of: w.limit.of, per: w.limit.per }, late: late(w.way) }]
      : [],
  );
  const single = sheet.ways.find((w) => w.way === "single" && w.canBook);
  const bookable = sheet.refusal === null && (holdings.length > 0 || single !== undefined || sheet.ways.some((w) => w.way === "free" && w.canBook));
  // Something of theirs that doesn't pay for this class, and why: said beside what can be bought.
  const stopped = holdings.length > 0 ? undefined : sheet.ways.find((w) => !w.canBook && w.reason !== undefined && ["starts", "week", "month"].includes(w.reason));
  const refusal = sheet.refusal !== null ? refusalOf(sheet.refusal, around, sheet.ways) : stopped !== undefined ? refusalOf({ reason: stopped.reason!, ...(stopped.at === undefined ? {} : { at: stopped.at }) }, around, sheet.ways) : null;
  const waitable = sheet.list?.on === true && sheet.state === "full" && (sheet.refusal === null || sheet.refusal.reason === "full");
  const until = sheet.cancelRule?.freeUntil ?? around.session.cancelUntil;
  return {
    sessionId: sheet.session,
    forId,
    may: waitable ? "wait" : bookable ? "book" : "no",
    refusal: waitable ? { why: "full" } : (refusal ?? (bookable ? null : { why: "ask" })),
    holdings,
    spots: sheet.spots === null ? null : around.spots.map((s): Spot => { const out = sheet.spots!.out.find((o) => o.number === s.number); return { id: s.id, name: s.name, row: s.row, col: s.col, kind: s.kind, state: out !== undefined ? "off" : sheet.spots!.taken.includes(s.number) ? "taken" : "free", backOn: out === undefined ? null : day(out.until) }; }),
    cancel: { until, free: until !== null && !isPast(until, around.now) },
    buy: { intro: sheet.newcomer && sheet.for.mayBuy && holdings.length === 0 ? around.intro : null, dropIn: single === undefined || dropInId === null || !sheet.for.mayBuy ? null : { id: dropInId, name: around.house.types.find((t) => t.id === around.session.typeId)?.dropIn?.name ?? "", price: amount(single.price) ?? 0, deskOnly: false } },
    rules: sheet.rules.signed ? null : around.rules,
    list: sheet.list === null || !sheet.list.on || sheet.list.cutoff === null ? null : { waiting: sheet.list.waiting, position: sheet.list.position ?? sheet.list.waiting + 1, cutoffAt: sheet.list.cutoff, freeUntil: null },
  };
}

/** What a cancel costs now, from the same sheet. */
export function cancelOf(sheet: Sheet, used: string | null): CancelAnswer | null {
  const b = sheet.booking;
  if (b === null) return null;
  const loses = b.cancel.loses;
  const fee = amount(loses?.fee);
  return {
    outcome: !b.cancel.late ? "free" : loses?.kind === "credit" ? "late-credit" : loses?.kind === "price" ? "late-price" : fee !== null ? "late-fee" : "late-nothing",
    way: b.way, used, fee, until: b.cancel.freeUntil, excusable: b.cancel.late && b.way === "membership",
  };
}

/** The refusal in an error of the booking door, or null for another error. */
export function refusedWith(error: unknown): SheetRefusal | null {
  if (!(error instanceof DoorError) || error.code !== "PUBLIC_BOOK_REFUSED") return null;
  return typeof error.details["reason"] === "string" ? (error.details as unknown as SheetRefusal) : null;
}

export const isPast = (moment: Moment | null, now: number): boolean => moment !== null && Date.parse(moment) <= now;
