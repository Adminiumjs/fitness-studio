/**
 * What the studio's own pages may do with the browser key Adminium makes at install: a visitor reads the timetable, the
 * classes and the prices; a signed-in member reads their own rows, books, signs and buys through Adminium's doors.
 *
 * A page never decides whose membership a booking spends, how many places are left, or how old somebody is.
 */
import { withdrawEntry } from "@adminiumjs/legal-kit/manifest";

import { setting } from "./columns.ts";
import { KIOSK } from "./role-keys.ts";
import { TEXT_CONSENT } from "./texts.ts";

const mine = { claimedBy: { table: "people", column: "person_id" }, level: "verified" } as const;
const active = [{ column: "active", op: "eq", value: true }];

const SESSION_SEEN = ["id", "class_type_id", "title", "level", "location_id", "room_id", "instructor_id", "usual_instructor_id", "substitute", "starts_at", "ends_at", "places", "usable", "online_places", "booked", "booked_online", "offered", "free", "age_from", "age_to", "waiting", "opens_at", "members_open_at", "cancel_until", "list_cutoff_at", "list_on", "state"];
const SESSION_ASKED = ["id", "location_id", "class_type_id", "instructor_id", "starts_at"];

/** The buyer's own words: which terms they were shown and agreed to, and the two ticks about using a pack at once. */
const ORDER_SAID = ["legal_version", "early_use", "knows_used_up"];
const ORDER = {
  select: ["id", "ref", "state", "total", "due", "currency", "usable_from", "starts_at_once"],
  writable: [...ORDER_SAID, "client_key"],
  clientKey: "client_key",
  defaults: { channel: "online", proved: true },
  maxOpen: { column: "state", values: ["open"], n: 5 },
  requirePayments: "on",
};
const PACK_LINE = {
  select: ["id", "name", "classes", "amount"],
  writable: ["pack_product_id"],
  requires: ["pack_product_id"],
  defaults: { kind: "pack" },
};

export const PUBLIC_ACCESS = [
  // ── a visitor ──
  {
    table: "settings",
    methods: ["GET"],
    everySurface: true,
    pictures: ["logo"],
    select: ["id", "studio_name", "legal_name", "mark", "tagline", "address", "country", "email", "phone", "logo", "accent", "look", "announcement", "currency", "vat_rate", "legal_profile", "consent_age", "opening", "open_days", "release_day", "release_time", "members_earlier_hours", "cancel_hours", "list_cutoff_hours", "claim_minutes", "strikes_count", "strikes_days", "strikes_block_days", "fee_applies", "fee_amount", "quiet_from", "quiet_to", "sells_eu", "eu_on"],
  },
  { table: "locations", methods: ["GET"], select: ["id", "name", "address", "phone", "email", "directions", "position"], filters: active },
  { table: "rooms", methods: ["GET"], select: ["id", "location_id", "name", "pick_spot"], filters: active },
  { table: "spots", methods: ["GET"], select: ["id", "room_id", "name", "row", "col", "kind"], filters: active },
  { table: "closures", methods: ["GET"], select: ["id", "location_id", "from_on", "to_on", "reason"], filters: active },
  { table: "class_groups", methods: ["GET"], select: ["id", "name", "position"] },
  {
    table: "class_types",
    methods: ["GET"],
    select: ["id", "name", "kind", "level", "minutes", "icon", "about", "bring", "picture", "group_id", "wide_group_id", "drop_in_id", "free", "age_from", "age_to", "position"],
    pictures: ["picture"],
    filters: [...active, { column: "kind", op: "in", value: ["class", "kids"] }],
  },
  { table: "instructors", methods: ["GET"], select: ["id", "name", "teaches", "bio", "photo", "position"], pictures: ["photo"], filters: active },
  // The public timetable: neither a private nor a children's class, and never who is in.
  {
    table: "sessions",
    methods: ["GET"],
    select: SESSION_SEEN,
    filters: [{ column: "kind", op: "eq", value: "class" }, { column: "state", op: "in", value: ["planned", "taught", "cancelled"] }],
    filterable: SESSION_ASKED,
  },
  // Children's classes with their days and times: only for somebody a guardian link joins to somebody now.
  {
    table: "sessions",
    name: "children",
    methods: ["GET"],
    select: SESSION_SEEN,
    filters: [{ column: "kind", op: "eq", value: "kids" }, { column: "open_online", op: "eq", value: 1 }, { column: "state", op: "in", value: ["planned", "taught", "cancelled"] }, { column: "starts_at", op: "from-today" }],
    level: "verified",
    family: true,
  },
  {
    table: "membership_plans",
    methods: ["GET"],
    select: ["id", "name", "description", "price", "period", "period_count", "joining_fee", "minimum_periods", "minimum_total", "covers", "everywhere", "per_week", "per_month", "open_days", "guardians_only", "pause_on", "pauses_a_year", "pause_min_periods", "pause_max_periods", "pause_notice_days", "pause_fee", "pause_moves_term", "sort"],
    filters: active,
  },
  { table: "plan_class_types", methods: ["GET"], select: ["id", "plan_id", "class_type_id"] },
  { table: "plan_locations", methods: ["GET"], select: ["id", "plan_id", "location_id"] },
  { table: "pack_products", methods: ["GET"], select: ["id", "name", "description", "price", "classes", "valid_days", "covers", "class_type_id", "group_id", "everywhere", "only_at", "intro", "position"], filters: active },
  { table: "drop_ins", methods: ["GET"], select: ["id", "name", "price", "desk_only", "position"], filters: active },
  { table: "house_rules", methods: ["GET"], select: ["id", "version", "body", "published_at"], filters: [{ column: "state", op: "eq", value: "current" }] },

  // "Withdraw from contract", signed in or not: nothing is looked up, and the answer is the same for every address.
  // Behind the human check, twice a day an address, three an hour a visitor.
  withdrawEntry({ table: "withdrawal_notices" }),

  // ── signing in, and one's own rows ──
  // Somebody new has a person before the code goes out. The answer is the same for an address that has one.
  {
    table: "sign_ups",
    methods: ["POST"],
    select: ["id"],
    writable: ["email", "language"],
    requires: ["email"],
    claimedBy: { table: "people", column: "person_id", optional: true },
    level: "verified",
    identity: { table: "people", email: "email", link: "person_id", fill: { language: "language" } },
    humanCheck: true,
    anonymous: { perValue: { columns: ["email"], n: 5 }, perIpHour: 20, perKeyHour: 300 },
  },
  {
    table: "people",
    methods: ["GET"],
    select: ["id", "name", "phone", "language", "home_location_id", "blocked_until", "reminders", "texts_ok"],
    claim: { verify: "email-link", email: "email", remember: { days: 30, idleDays: 7, setting: { days: setting("keep_signed_in_days"), idleDays: setting("idle_days") } } },
    humanCheck: true,
    download: true,
    guardians: {
      table: "guardian_links",
      guardian: "guardian_id",
      student: "child_id",
      state: { column: "state", active: "active", ended: "ended", invited: "invited" },
      proofs: { guardian: "guardian_proved_at", student: "child_accepted_at", office: "desk_confirmed_at", made: "added_by_guardian_at" },
      ended: "ended_at",
      endedBy: "ended_by",
      expires: "invite_ends_at",
      // Worked out from the date of birth, each time. Given once by the person, or by a guardian for their child.
      minor: { born: "born_on", age: 18, setting: setting("age_of_majority"), once: true },
      // A guardian adds a child of theirs; gives a teenager a sign-in; asks a second guardian, or a child who has one.
      adds: {
        name: "name",
        person: { made_by: "guardian", state: "active" },
        link: { started_by: "guardian" },
        most: 8,
        login: { age: 16, setting: setting("consent_age") },
        invites: { person: { made_by: "guardian", state: "invited" } },
      },
      comesOfAge: { asked: "of_age_asked_at", days: 14, endedBy: "age" },
    },
    // Their own classes, and no child's: a calendar's address is copied and forwarded.
    calendar: {
      table: "sessions",
      through: [{ table: "bookings", from: "person_id", to: "session_id", where: [{ column: "state", in: ["booked", "attended"] }] }],
      title: "title",
      starts: "starts_at",
      ends: "ends_at",
      name: setting("studio_name"),
    },
    forget: { columns: ["name", "email", "phone", "born_on", "photo"], copies: true },
  },
  // A child's name and day of birth, for whoever follows them: they gave the day themselves.
  { table: "people", name: "child", methods: ["GET"], select: ["id", "name", "born_on"], claimedBy: { table: "people", column: "id" }, level: "verified", guardian: true },
  { table: "people", methods: ["PATCH"], select: ["id", "name", "phone", "language", "home_location_id", "reminders", "texts_ok"], writable: ["name", "phone", "language", "home_location_id", "reminders", "texts_ok"], textConsent: TEXT_CONSENT, claimedBy: { table: "people", column: "id" }, level: "verified" },
  // Booked, cancelled and given up through Adminium's own door, for oneself or for a child one follows.
  { table: "bookings", methods: ["GET"], select: ["id", "ref", "session_id", "way", "title", "location_id", "starts_at", "cancel_until", "promoted_free_until", "spot_id", "state", "total", "due", "promoted", "refilled", "excused", "excused_asked_at", "late_fee"], ...mine, guardian: true, book: { guardian: true } },
  // The house rules, signed by typing one's name: for oneself, or by a guardian for their child. Adminium writes the moment.
  { table: "rule_signatures", methods: ["GET", "POST"], select: ["id", "version", "signed_at"], writable: ["rules_id", "typed_name"], defaults: { where: "online" }, ...mine, guardian: { writes: ["POST"], stamp: "given_by_id" } },
  // A pack, bought for oneself or for a child one follows: an order with its one line, then paid on Adminium's own page. An
  // intro offer goes to somebody new (`book.ts`); for a child it is sold at the desk, since its line is put on afterwards.
  { table: "orders", name: "buy", methods: ["POST"], ...ORDER, ...mine, children: { order_lines: { via: "order_id", ...PACK_LINE, min: 1, max: 1 } } },
  // For a child: the order names the child and the pack, and Adminium stamps the guardian through a link that is active now,
  // and puts the pack's line on it.
  { table: "orders", name: "buy_for", methods: ["POST"], ...ORDER, writable: [...ORDER.writable, "child_pack_id"], requires: ["child_pack_id"], agrees: [{ column: "child_pack_id", path: ["intro"], eq: { value: false } }], claimedBy: { table: "people", column: "for_person_id" }, level: "verified", guardian: { writes: ["POST"], stamp: "bought_by_id", only: true } },
  // One the desk prepared: the ticks and the yes are the buyer's own, and stand once it is paid (`states.ts`).
  { table: "orders", name: "prepared", methods: ["PATCH"], select: ["id", "state"], writable: ORDER_SAID, ...mine },
  // Without what a withdrawal would give back: it falls as each class begins, which tells a guardian whose link has ended
  // when the child trains. The withdrawal itself says it.
  { table: "orders", methods: ["GET"], select: ["id", "ref", "state", "channel", "created_at", "pay_until", "total", "vat", "currency", "paid_at", "early_use", "no_right", "usable_from", "starts_at_once"], ...mine },
  { table: "order_lines", methods: ["GET"], select: ["id", "order_id", "kind", "pack_product_id", "name", "classes", "valid_days", "for_person_id", "only_at", "amount"], visibleWith: { table: "orders", via: "order_id" }, level: "verified" },
  { table: "fees", methods: ["GET"], select: ["id", "ref", "title", "class_at", "amount", "due", "state", "still_charged", "due_on", "waive_until", "asked_at"], claimedBy: { table: "people", column: "payer_id" }, level: "verified" },
  { table: "withdrawals", methods: ["GET"], select: ["id", "order_id", "received_at", "refund_by", "classes_used", "classes_sold", "kept", "refund", "refunded_at", "state"], ...mine },
  { table: "owed", methods: ["GET"], select: ["id", "ref", "had", "bank_charge", "amount", "due", "state", "created_at"], ...mine },
  // For the member, and for whoever pays for them: the mail about it goes to the payer.
  ...["person_id", "payer_id"].map((column) => ({ table: "serious_requests", ...(column === "payer_id" ? { name: "requests_paid" } : {}), methods: ["GET"], select: ["id", "membership_id", "plan_name", "state", "created_at"], claimedBy: { table: "people", column }, level: "verified" })),

  // ── the tablet by the door: its own location, by the key it signs in with ──
  { table: "settings", key: KIOSK, methods: ["GET"], select: ["studio_name"] },
  { table: "house_rules", key: KIOSK, methods: ["GET"], select: ["id", "version", "body", "published_at"], filters: [{ column: "state", op: "eq", value: "current" }] },
  { table: "locations", key: KIOSK, methods: ["GET"], select: ["id", "name"], ofStaff: true },
];
