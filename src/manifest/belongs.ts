/**
 * Whose rows are whose: what a role that reaches "its own" rows reaches.
 *
 *   - a location is its staff's (`location_staff`): its manager's and its front desk's;
 *   - what carries a location is whoever's the location is;
 *   - a class is also its instructor's, and so are its bookings;
 *   - a person is a location's when it is their home, or when they booked or wait there; an instructor's when they booked a class
 *     of theirs.
 *
 * Somebody who both runs one location and teaches at another reaches the location and their own classes, no more.
 */
import { DESK, MANAGER } from "./role-keys.ts";

/** Its location's staff, read straight from the listing by the location the row carries. */
const viaLocation = [{ through: { table: "location_staff", link: "location_id", on: "location_id", user: "user_id" } }];
const viaPerson = [{ via: "person_id" }];
const viaCounted = [{ through: { table: "location_staff", link: "location_id", on: "counts_for", user: "user_id" } }];

/** Rows that carry a location of their own. */
export const LOCATION_ROWS = [
  "devices",
  "rooms",
  "spots",
  "spot_blocks",
  "timetable_slots",
  "closures",
  "slot_refusals",
  "strikes",
  "fees",
  "orders",
  "owed",
  "booking_codes",
  "membership_periods",
  "pauses",
  "serious_requests",
];
/** Rows of a class: its location's, and its instructor's. */
export const CLASS_ROWS = ["sessions", "bookings", "waiting_list"];
/** Rows about a person. */
export const PERSON_ROWS = ["people", "notes", "rule_signatures", "memberships", "outbox"];

export const BELONGS: Record<string, unknown[]> = {
  location_staff: [{ column: "user_id" }],
  locations: [{ through: { table: "location_staff", link: "location_id", user: "user_id" } }],
  ...Object.fromEntries(LOCATION_ROWS.map((ref) => [ref, viaLocation])),
  // Its manager and its front desk may give a class to somebody else who teaches there, with an account or without one.
  sessions: [
    ...viaLocation,
    {
      column: "instructor_id",
      person: "user_id",
      standIn: { roles: [MANAGER, DESK], place: "location_id", among: { table: "instructor_locations", link: "instructor_id", place: "location_id" } },
    },
  ],
  bookings: [...viaLocation, { via: "session_id" }],
  waiting_list: [...viaLocation, { via: "session_id" }],
  // A payment counts for a location, and is also whoever's the thing it pays is: what is still to pay on a booking is
  // worked out from every payment of it.
  payments: [...viaCounted, { via: "order_id" }, { via: "booking_id" }, { via: "fee_id" }, { via: "pause_id" }, { via: "owed_id" }],
  // Counted on a membership's payment, so whoever has that has these.
  money_events: [...viaCounted, { via: "period_id" }],
  people: [
    { through: { table: "location_staff", link: "location_id", on: "home_location_id", user: "user_id" } },
    { through: { table: "bookings", link: "person_id", via: "location_id" } },
    { through: { table: "bookings", link: "person_id", via: "session_id" } },
    // Somebody waiting is called and moved up by the desk: a place on a list with nobody's name on it helps no one.
    { through: { table: "waiting_list", link: "person_id", via: "location_id" } },
  ],
  notes: viaPerson,
  rule_signatures: viaPerson,
  outbox: viaPerson,
  memberships: [...viaPerson, ...viaLocation],
  order_lines: [{ via: "order_id" }],
  withdrawals: [{ via: "order_id" }],
  guardian_links: [{ via: "child_id" }],
  instructor_locations: viaLocation,
  instructors: [{ column: "user_id" }, { through: { table: "instructor_locations", link: "instructor_id", via: "location_id" } }],
  // Whoever teaches a person's booked class, from the day before it to its end: by the class's instructor alone, never by
  // running the location. A stand-in reaches them as soon as the class is theirs.
  // Also once somebody is let in, or marked as missed: the class is when the instructor needs it.
  health_consents: [
    { through: { table: "bookings", link: "person_id", on: "person_id", user: "instructor_id", person: "user_id", near: { column: "starts_at", daysBefore: 1, daysAfter: 0 }, while: { column: "state", in: ["booked", "attended", "no_show"] } } },
  ],
  // The rule whoever signs in is paid by.
  pay_rules: [{ through: { table: "instructors", link: "pay_rule_id", user: "user_id" } }],
};
