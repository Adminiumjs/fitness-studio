/**
 * Health questions a member may answer, for whoever teaches them: never asked before a booking or a purchase, and never a
 * condition of one. Under the studio's own age a guardian answers alone; from there to eighteen both agree; then the
 * person alone.
 *
 * They go at once when the consent is taken back, thirty days after the last thing here that held them ended, and twelve
 * months after they were last confirmed.
 */
import { setting } from "./columns.ts";
import { TAKES_A_PLACE } from "./tables/bookings.ts";

/** What keeps somebody a customer: a membership that runs, a pack still good, a class to come. */
export const HELD_BY = [
  { table: "memberships", person: "person_id", open: { column: "status", in: ["pending", "scheduled", "trial", "active", "past_due", "paused", "ending"] }, ended: "ended_at" },
  { table: "order_lines", person: "for_person_id", until: { via: "order_id", from: "paid_at", days: "valid_days" } },
  { table: "bookings", person: "person_id", until: "starts_at", open: { column: "state", in: [...TAKES_A_PLACE, "late_cancelled"] } },
];

export const HEALTH = {
  addOn: "forms",
  // Where the mail that asks whether they are still right leads. It never says what it is about.
  page: "/account",
  consents: { table: "health_consents", person: "person_id", answer: "answer_id", version: "consent_version", givenBy: "given_by_id", confirmedAt: "confirmed_at" },
  age: { born: "born_on", own: setting("consent_age"), alone: 18 },
  kept: {
    by: HELD_BY,
    days: 30,
    months: 12,
  },
};
