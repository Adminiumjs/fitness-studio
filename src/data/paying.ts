/**
 * Whether somebody still pays for a membership, their own or a child's: then their account isn't deleted. The delete signs
 * them out for good, and the payment service would go on charging whoever can no longer open the page that cancels it.
 */
import type { PublicMembership } from "@adminiumjs/public-client";

import { addDays } from "../i18n/format.ts";
import type { Plan } from "./port.ts";

export interface Paying {
  /** `running`: cancel it first. `ends-later`: cancelled, and paid until `until`. `starting`: a payment left open. */
  reason: "running" | "ends-later" | "starting";
  /** The day it ends, or the moment an open payment runs out; null where nobody says. */
  until: string | null;
}
export class StillPaying extends Error {
  readonly paying: Paying;
  constructor(paying: Paying, cause?: unknown) {
    super(paying.reason, cause === undefined ? undefined : { cause });
    this.paying = paying;
  }
}
/** The memberships couldn't be read: nobody knows, so nothing is deleted. */
export class PayingUnread extends Error {}

/** What an account can be deleted under: a cancelled one is over for the service once no charge follows what is paid. */
type Held = Pick<PublicMembership, "status" | "way" | "plan" | "actions" | "paidByOther" | "paidThrough" | "trialEndsAt" | "endsAt" | "startsAt" | "startedAt">;
export interface Around {
  plan: (id: string) => Plan | undefined;
  /** The last day of a plan's minimum term that starts on a day. */
  termEnd: (plan: Plan, from: string) => string;
  day: (moment: string) => string;
  today: string;
}

function one(m: Held, around: Around): Paying | null {
  if (m.paidByOther === true || m.status === "ended" || m.status === "lapsed") return null;
  // Nothing is charged for a trial without a card: it ends by itself.
  if (m.way === "trial") return null;
  if (m.status === "pending") return m.way === "provider" ? { reason: "starting", until: null } : null;
  if (m.actions.includes("cancel")) return { reason: "running", until: null };
  const day = (at: string | null | undefined) => (at == null ? null : around.day(at));
  const [ends, paid] = [day(m.endsAt), day(m.paidThrough)];
  const cancelled = m.status === "cancelling" || (m.status === "trialing" && ends !== null && ends === day(m.trialEndsAt));
  // Still running, and no longer to be cancelled: its end is set for a later day.
  if (!cancelled) return { reason: "ends-later", until: ends };
  // By link, nothing more is asked for once it is cancelled.
  if (m.way !== "provider") return null;
  // The service charges on until the minimum term is over, and `endsAt` tells only what is paid.
  const plan = around.plan(m.plan);
  const term = plan === undefined || plan.minimum === null ? null : addDays(around.termEnd(plan, day(m.startsAt) ?? around.day(m.startedAt)), 1);
  const last = [term, paid === null ? day(m.startsAt) : null].filter((d): d is string => d !== null).sort().at(-1) ?? null;
  if (last !== null && last > around.today && (paid === null || last > paid)) return { reason: "ends-later", until: last };
  // A plan no longer shown, or a term a pause may have moved: its last charge isn't known here. Then what is paid runs out first.
  if ((plan === undefined || (term !== null && plan.pause?.movesTerm === true)) && ends !== null && ends > around.today) return { reason: "ends-later", until: ends };
  return null;
}

/** What to act on first is said first; of several that end later, the last. */
export function stillPaying(held: readonly Held[], around: Around): Paying | null {
  const found = held.map((m) => one(m, around)).filter((p): p is Paying => p !== null);
  const later = found.filter((p) => p.reason === "ends-later").sort((a, b) => (a.until ?? "9").localeCompare(b.until ?? "9"));
  return found.find((p) => p.reason === "running") ?? found.find((p) => p.reason === "starting") ?? later.at(-1) ?? null;
}

/**
 * Adminium's own no, from 0.4.10 on. An earlier client doesn't know the code and hands on another in its place, with the
 * status and what was said beside it: so those are looked at too.
 */
export function payingRefused(error: unknown, day: (moment: string) => string): Paying | null {
  const e = error as { code?: unknown; status?: unknown; params?: { reason?: unknown; until?: unknown } } | null;
  if (typeof e !== "object" || e === null) return null;
  const told = e.status === 409 && ["running", "ends-later", "starting"].includes(String(e.params?.reason));
  if (String(e.code) !== "PUBLIC_MEMBERSHIP_RUNNING" && !told) return null;
  const until = typeof e.params?.until === "string" && !Number.isNaN(Date.parse(e.params.until)) ? e.params.until : null;
  if (e.params?.reason === "ends-later") return { reason: "ends-later", until: until === null ? null : day(until) };
  if (e.params?.reason === "starting") return { reason: "starting", until };
  return { reason: "running", until: null };
}
