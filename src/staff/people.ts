/** What the member list and the record both read of a person: what they hold, what they owe, when they were last here. */
import { idOf, num, str, yes, type Row } from "../data/rows.ts";
import { addDays } from "../i18n/format.ts";
import type { HeldPack } from "./desk.ts";
import { isPast, todayOf } from "./facts.ts";
import type { StaffPort } from "./port.ts";

export interface Membership {
  id: string;
  person: string;
  payer: string | null;
  planId: string;
  plan: string;
  price: number;
  period: string;
  status: string;
  joinedAt: string;
  startsOn: string | null;
  paidThrough: string | null;
  /** The last day of the first minimum term; null without one, or when pauses move it. */
  minimumEnds: string | null;
  nextPlan: string | null;
  row: Row;
}
const RUNNING = ["active", "trial", "past_due", "paused", "ending", "scheduled"];
export const isRunning = (m: Membership): boolean => RUNNING.includes(m.status);

function monthsOn(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
export function membershipOf(row: Row, plans: Map<string, Row>, dayOf: (moment: string) => string): Membership {
  const plan = plans.get(String(row["plan_id"]));
  const start = str(row["starts_at"]) ?? String(row["joined_at"]);
  const minimum = num(plan?.["minimum_periods"]);
  const every = num(plan?.["period_count"]) ?? 1;
  const monthly = plan?.["period"] === "month" || plan?.["period"] === "year";
  return {
    id: String(row["id"]), person: String(row["person_id"]), payer: idOf(row["payer_id"]), planId: String(row["plan_id"]), plan: str(plan?.["name"]) ?? "", price: num(plan?.["price"]) ?? 0, period: str(plan?.["period"]) ?? "month", status: str(row["status"]) ?? "", joinedAt: String(row["joined_at"]),
    startsOn: str(row["starts_at"]) === null ? null : dayOf(String(row["starts_at"])), paidThrough: str(row["paid_through"])?.slice(0, 10) ?? null,
    minimumEnds: minimum === null || !monthly || yes(plan?.["pause_moves_term"]) ? null : addDays(monthsOn(dayOf(start), minimum * every * (plan?.["period"] === "year" ? 12 : 1)), -1),
    nextPlan: str(plans.get(String(row["next_plan_id"]))?.["name"]), row,
  };
}
export const packGood = (p: HeldPack, today: string): boolean => (p.left === null || p.left > 0) && (p.until === null || p.until >= today);
export const isBlocked = (port: StaffPort, person: Row): boolean => str(person["blocked_until"]) !== null && !isPast(port, str(person["blocked_until"]));
export const pausedUntil = (pauses: Row[], membership: string, port: StaffPort): string | null => {
  const today = todayOf(port);
  const one = pauses.find((p) => String(p["membership_id"]) === membership && p["state"] === "running" && String(p["until_on"]).slice(0, 10) >= today);
  return one === undefined ? null : String(one["until_on"]).slice(0, 10);
};
