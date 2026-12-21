/**
 * What a class's card says to the person looking at it: the button they may press, or why there is none. It chooses words
 * from what Adminium already said (when booking opens, how many places are left, what is theirs); whether they may book is
 * asked when they press.
 */
import type { Booking, Me, Session, Waiting } from "../data/port.ts";

export type Slot =
  | { kind: "cancelled" }
  | { kind: "ended"; booking: Booking | null }
  | { kind: "started" }
  | { kind: "booked"; booking: Booking }
  | { kind: "waiting"; place: Waiting }
  | { kind: "offered"; place: Waiting }
  | { kind: "not-open"; at: string; early: boolean }
  | { kind: "full"; waiting: number }
  | { kind: "full-no-list" }
  /** `left` is said only when it is worth hurrying for. */
  | { kind: "book"; left: number | null };

/** From this many places on, the number is said. */
export const FEW = 3;
const TAKES: ReadonlySet<Booking["state"]> = new Set(["held", "booked", "attended", "no_show"]);

export interface Eyes {
  now: number;
  me: Me | null;
  /** Whom they are booking for: null for themselves. */
  forId: string | null;
  bookings: readonly Booking[];
  waiting: readonly Waiting[];
}

export function slotOf(s: Session, { now, me, forId, bookings, waiting }: Eyes): Slot {
  if (s.state === "cancelled") return { kind: "cancelled" };
  // Looking for themselves, a guardian sees what the family has; looking for one child, that child's alone.
  const theirs = (x: { sessionId: string; forId: string | null }) => x.sessionId === s.id && (forId === null || x.forId === forId);
  const own = <T extends { forId: string | null }>(list: T[]) => list.find((x) => x.forId === forId) ?? list[0];
  const booking = own(bookings.filter((b) => theirs(b) && TAKES.has(b.state))) ?? null;
  if (Date.parse(s.endsAt) <= now || s.state === "taught") return { kind: "ended", booking };
  if (booking !== null) return { kind: "booked", booking };
  const place = own(waiting.filter(theirs));
  if (place !== undefined) return { kind: place.state === "offered" ? "offered" : "waiting", place };
  if (Date.parse(s.startsAt) <= now) return { kind: "started" };
  const early = me?.member === true && s.membersOpenAt !== null;
  const opens = early ? s.membersOpenAt : s.opensAt;
  if (opens !== null && Date.parse(opens) > now) return { kind: "not-open", at: opens, early };
  if (s.free > 0) return { kind: "book", left: s.free <= FEW ? s.free : null };
  const listed = s.listOn && (s.listCutoffAt === null || Date.parse(s.listCutoffAt) > now);
  return listed ? { kind: "full", waiting: s.waiting } : { kind: "full-no-list" };
}
