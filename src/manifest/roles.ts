/**
 * The studio's staff roles, kept by Adminium on every read and write. The owner is the install's admin and needs none.
 *
 *   manager      runs their locations: the timetable, the classes, the members who train there, the money taken there. No
 *                pay rule and no pay figure of anybody; their instructors' lines in Earnings.
 *   desk         serves their locations: bookings, check-ins, members, purchase links, payments by hand. No price is
 *                theirs to change, and nothing of pay is theirs to read.
 *   instructor   their own classes: who is in, whether they came. Who a person is, never how to reach them beyond a phone
 *                number, and their own pay.
 *   kiosk        a tablet at the door: its own screen and nothing else.
 *
 * "Their" is worked out from the rows (`belongs.ts`), never from a screen. A manager, a front desk and an instructor sign
 * in with a second factor.
 */
import { PAGE_TABLES } from "./pages.ts";
import { DESK, INSTRUCTOR, KIOSK, MANAGER } from "./role-keys.ts";
import { TABLES } from "./tables.ts";
import type { Column } from "./columns.ts";

const read = (table: string) => `table:@${table}:read`;
const grant = (table: string, ...actions: string[]) => actions.map((action) => `table:@${table}:${action}`);
const pii = (table: string) => `table:@${table}:read_pii`;
type Limit = Record<string, unknown>;

/** What the whole studio shares: the same at every location, and changed by the owner. */
export const SHARED = [
  "settings", "locations", "class_groups", "drop_ins", "class_types", "class_type_instructors", "instructors", "house_rules",
  "membership_plans", "plan_class_types", "plan_locations", "pack_products", "rooms", "spots", "spot_blocks", "closures", "instructor_locations",
];
/** What a role reaches at its own locations alone. */
const AT_LOCATION = [
  "timetable_slots", "slot_refusals", "sessions", "bookings", "waiting_list", "strikes", "fees", "devices", "people", "notes", "rule_signatures", "guardian_links",
  "memberships", "membership_periods", "pauses", "orders", "order_lines", "booking_codes", "payments", "money_events", "owed", "withdrawals",
];
/** Written by Adminium alone. */
const ENGINE_ONLY = new Set(["money_events", "membership_periods"]);

const own = { reach: "own" };
/** A role's limits, with "own rows" on every table of `tables` for each action it holds there. */
function atOwn(permissions: string[], tables: string[], limits: Record<string, Limit> = {}): Record<string, Limit> {
  const out: Record<string, Limit> = { ...limits };
  for (const t of tables) {
    const rows = Object.fromEntries(["read", "update", "delete"].filter((a) => permissions.includes(`table:@${t}:${a}`)).map((a) => [a, own]));
    if (Object.keys(rows).length > 0) out[t] = { ...out[t], rows };
  }
  return out;
}
/** The pages a role is shown: those over the tables it reads. */
const pagesFor = (tables: string[]) => Object.entries(PAGE_TABLES).filter(([, table]) => tables.includes(table)).map(([ref]) => `page:@${ref}:view`);

const columnsOf = (table: string): Column[] => TABLES.find((t) => t.ref === table)!.columns;
/** Every column of a table but some: a new column of pay must be named here before anybody but the owner reads it. */
const allBut = (table: string, hidden: string[]) => {
  for (const c of hidden) if (!columnsOf(table).some((column) => column.ref === c)) throw new Error(`${table} has no column "${c}"`);
  return columnsOf(table).map((c) => c.ref).filter((c) => !hidden.includes(c));
};

/** A class's pay: the owner's and its own instructor's. */
export const PAY_COLUMNS = ["pay_rule_id", "payee_code", "pay_employed", "pay_basis", "pay_base", "pay_per_head", "pay_above", "pay_bonus", "pay_bonus_from", "pay_scale_id", "pay_step_id", "pay_step", "pay", "pays_line", "pay_late_code", "pays_late", "pay_elsewhere"];
const SESSION_SEEN = { readable: allBut("sessions", PAY_COLUMNS) };
/** Columns Adminium works out are nobody's to write: a role that updates a table whole writes everything but those. */
const WORKED_OUT = new Set(["copy", "formula", "rollup", "stamp", "code", "linkBy", "band", "sequence", "format", "secondFactor"]);
const workedOut = (c: Column) => Object.keys(c.rules ?? {}).some((rule) => WORKED_OUT.has(rule));
/** What a person types of a class. A column a role doesn't read isn't its to write either: a class's payee, and whether it was paid. */
const SESSION_TYPED = columnsOf("sessions").filter((c) => c.role === undefined && !workedOut(c) && SESSION_SEEN.readable.includes(c.ref) && c.ref !== "usable").map((c) => c.ref);

const INSTRUCTOR_SEEN = { readable: allBut("instructors", ["payee_id", "payee_code", "pay_rule_id", "employed", "self_billing", "small_trader", "second_factor"]) };

// ── manager ─────────────────────────────────────────────────────────────────
const MANAGER_WRITES = ["timetable_slots", "sessions", "closures", "rooms", "spots", "spot_blocks", "devices"];
const MANAGER_TABLES = [...SHARED, ...AT_LOCATION, "outbox"];
const MANAGER_PERMISSIONS = [
  "app:@:staff",
  ...MANAGER_TABLES.map(read),
  ...MANAGER_WRITES.flatMap((t) => grant(t, "create", "update", "delete")),
  ...grant("locations", "update"),
  ...grant("slot_refusals", "update"),
  ...["bookings", "people"].flatMap((t) => grant(t, "create", "update")),
  ...grant("waiting_list", "update"),
  // An order prepared at the desk is paid by its payment and given back by its own doors, never by typing on it.
  ...grant("orders", "create"),
  ...["strikes", "fees", "guardian_links", "memberships"].flatMap((t) => grant(t, "update")),
  ...["order_lines", "payments", "guardian_links", "rule_signatures"].flatMap((t) => grant(t, "create")),
  ...grant("notes", "create", "update", "delete"),
  "memberships:@:manage",
  ...["people", "orders", "fees", "memberships", "outbox", "guardian_links", "rule_signatures", "notes", "bookings"].map(pii),
  ...pagesFor(MANAGER_TABLES),
];

// ── front desk ──────────────────────────────────────────────────────────────
const DESK_TABLES = [...SHARED, ...AT_LOCATION.filter((t) => !["slot_refusals", "money_events", "withdrawals"].includes(t))];
const DESK_PERMISSIONS = [
  "app:@:staff",
  ...DESK_TABLES.map(read),
  // A private, and the substitute of a class.
  ...grant("sessions", "create", "update"),
  ...["bookings", "people"].flatMap((t) => grant(t, "create", "update")),
  ...grant("waiting_list", "update"),
  // An order prepared at the desk is paid by its payment and given back by its own doors, never by typing on it.
  ...grant("orders", "create"),
  ...["strikes", "fees"].flatMap((t) => grant(t, "update")),
  ...["order_lines", "payments", "guardian_links", "rule_signatures", "notes"].flatMap((t) => grant(t, "create")),
  "memberships:@:manage",
  ...["people", "orders", "fees", "memberships", "guardian_links", "bookings"].map(pii),
  ...pagesFor(DESK_TABLES),
];

// ── instructor ──────────────────────────────────────────────────────────────
const INSTRUCTOR_SHARED = ["settings", "locations", "rooms", "spots", "spot_blocks", "closures", "class_groups", "class_types", "class_type_instructors", "instructors"];
const INSTRUCTOR_OWN = ["sessions", "bookings", "waiting_list", "people", "pay_rules"];
const INSTRUCTOR_PERMISSIONS = [
  "app:@:staff",
  ...[...INSTRUCTOR_SHARED, ...INSTRUCTOR_OWN, "pay_scales", "pay_steps"].map(read),
  // Mark who came, mark the class taught, correct the count.
  ...grant("bookings", "update"),
  ...grant("sessions", "update"),
  // Whose class is theirs to teach, from the day before: whether they answered health questions, and the answers in Forms.
  read("health_consents"),
  ...pagesFor(["sessions", "bookings"]),
];

/** What staff at the desk may change of a class: who teaches it and its note. Its time, room and places are the manager's. */
const DESK_SESSION = { ...SESSION_SEEN, creatable: SESSION_TYPED, writable: ["instructor_id", "usual_instructor_id", "change_note", "state", "tell_members", "heads_counted"] };
/** A place is booked, given up and moved by Adminium's own door, which `create` opens. By hand: who came, an excuse, and money given back. */
const EXCUSE = { writable: ["state", "excused", "excuse_refused_at", "came_by", "given_back_at"] };
/** Its own locations and their rooms: a class put into another location's room would be that location's. */
const OWN_PLACES = { locations: { rows: { read: own } }, rooms: { rows: { read: own } } };
/** Adminium moves the list; the studio says who goes first. */
const FIRST_IN_LINE = { writable: ["priority"] };
const WAIVE_MARK = { writable: ["waived_at"] };
/** House rules somebody signs on the desk's own screen: said to be signed there, never online. */
const SIGNED_HERE = { creatable: ["person_id", "rules_id", "typed_name", "where"], creatableValues: { where: ["desk"] } };
/** A closed day of one location: the whole studio is the owner's to close. */
const ONE_PLACE = { creatable: ["location_id", "from_on", "to_on", "reason", "active", "holiday_id"], writable: ["location_id", "from_on", "to_on", "reason", "active", "holiday_id"] };
const WAIVE_FEE = { writable: ["state"], writableValues: { state: ["waived"] } };
const MEMBER_NOTE = { writable: ["staff_note"] };

const WRITTEN = [
  {
    key: MANAGER,
    secondFactor: true,
    name: "Studio manager",
    permissions: MANAGER_PERMISSIONS,
    limits: atOwn(MANAGER_PERMISSIONS, [...AT_LOCATION, "outbox"], {
      locations: { rows: { read: own, update: own } },
      closures: { rows: { update: own, delete: own }, ...ONE_PLACE },
      rooms: { rows: { read: own, update: own, delete: own } },
      spots: { rows: { update: own, delete: own } },
      spot_blocks: { rows: { update: own, delete: own } },
      sessions: { ...SESSION_SEEN, creatable: SESSION_TYPED },
      instructors: INSTRUCTOR_SEEN,
      bookings: EXCUSE,
      strikes: WAIVE_MARK,
      rule_signatures: SIGNED_HERE,
      waiting_list: FIRST_IN_LINE,
      fees: WAIVE_FEE,
      memberships: MEMBER_NOTE,
      // What the studio checked, and that it did. The guardian's and the teenager's own proofs are Adminium's.
      guardian_links: { writable: ["state", "desk_confirmed_at", "desk_confirmed_by", "desk_check", "ended_by"] },
    }),
    // The pay lines of the instructors who teach at their locations, and nothing else of Earnings; the days to close on.
    tables: [
      { addOn: "earnings", table: "lines", actions: ["read"], limit: { rows: { read: { reach: "own", host: { table: "instructors", column: "payee_id", via: "payee_id" } } } } },
      { addOn: "holiday-calendars", table: "holidays", actions: ["read"] },
    ],
  },
  {
    key: DESK,
    secondFactor: true,
    name: "Front desk",
    permissions: DESK_PERMISSIONS,
    limits: atOwn(DESK_PERMISSIONS, AT_LOCATION, {
      ...OWN_PLACES,
      sessions: DESK_SESSION,
      instructors: INSTRUCTOR_SEEN,
      bookings: EXCUSE,
      strikes: WAIVE_MARK,
      rule_signatures: SIGNED_HERE,
      waiting_list: FIRST_IN_LINE,
      fees: WAIVE_FEE,
    }),
  },
  {
    key: INSTRUCTOR,
    secondFactor: true,
    name: "Instructor",
    permissions: INSTRUCTOR_PERMISSIONS,
    limits: atOwn(INSTRUCTOR_PERMISSIONS, INSTRUCTOR_OWN, {
      instructors: INSTRUCTOR_SEEN,
      sessions: { writable: ["state", "heads_counted"], writableValues: { state: ["taught", "planned"] } },
      bookings: { readable: ["id", "session_id", "person_id", "way", "spot_id", "state", "starts_at", "title", "location_id", "promoted", "excused", "holds_place", "came_at"], writable: ["state", "came_by"], writableValues: { state: ["attended", "no_show"], came_by: ["instructor"] }, writableFrom: { state: ["booked", "attended", "no_show"] } },
      people: { readable: ["id", "name", "short_name", "photo", "phone", "state"] },
      health_consents: { rows: { read: own } },
      waiting_list: { readable: ["id", "session_id", "person_id", "state", "joined_at", "priority"] },
    }),
    tables: [
      ...["payees", "lines", "statements", "payouts"].map((table) => ({
        addOn: "earnings",
        table,
        actions: ["read"],
        limit: { rows: { read: { reach: "own", host: { table: "instructors", column: "payee_id", ...(table === "payees" ? {} : { via: "payee_id" }) } } } },
      })),
      { addOn: "forms", table: "health_answers", actions: ["read"], limit: { rows: { read: { reach: "own", host: { table: "health_consents", column: "answer_id" } } } } },
    ],
  },
  // A tablet: it reaches the app's own check-in screen through a key of its own, and no table.
  { key: KIOSK, name: "Check-in tablet", screensOnly: true, permissions: ["app:@:staff"] },
];

export const ROLES = WRITTEN.map((role) => {
  const limits: Record<string, Limit> = { ...((role as { limits?: Record<string, Limit> }).limits ?? {}) };
  for (const t of TABLES) {
    if (ENGINE_ONLY.has(t.ref) || !role.permissions.includes(`table:@${t.ref}:update`) || limits[t.ref]?.["writable"] !== undefined) continue;
    if (!t.columns.some(workedOut)) continue;
    const seen = limits[t.ref]?.["readable"] as string[] | undefined;
    limits[t.ref] = { ...limits[t.ref], writable: t.columns.filter((c) => c.role === undefined && !workedOut(c) && (seen === undefined || seen.includes(c.ref))).map((c) => c.ref) };
  }
  return { ...role, ...(Object.keys(limits).length === 0 ? {} : { limits }) };
});
