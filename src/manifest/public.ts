/**
 * What the studio's own pages may do with the browser key Adminium makes at install, as far as Adminium can keep it safe
 * today: a visitor reads the timetable, the classes and the prices; a signed-in member reads their own rows.
 *
 * Nothing here books, joins a list, buys or signs yet: each of those waits for a door of Adminium's own (`pending.ts`),
 * because a page may never decide whose membership a booking spends or how many places are left.
 */
import { withdrawEntry } from "@adminiumjs/legal-kit/manifest";

import { setting } from "./columns.ts";
import { TEXT_CONSENT } from "./texts.ts";

const mine = { claimedBy: { table: "people", column: "person_id" }, level: "verified" } as const;
const active = [{ column: "active", op: "eq", value: true }];

export const PUBLIC_ACCESS = [
  // ── a visitor ──
  {
    table: "settings",
    methods: ["GET"],
    everySurface: true,
    select: ["studio_name", "legal_name", "mark", "tagline", "address", "country", "email", "phone", "logo", "accent", "look", "announcement", "currency", "vat_rate", "legal_profile", "consent_age", "opening", "open_days", "release_day", "release_time", "members_earlier_hours", "cancel_hours", "list_cutoff_hours", "claim_minutes", "strikes_count", "strikes_days", "strikes_block_days", "fee_applies", "fee_amount", "quiet_from", "quiet_to", "sells_eu", "eu_on"],
  },
  { table: "locations", methods: ["GET"], select: ["id", "name", "address", "phone", "email", "directions", "position"], filters: active },
  { table: "rooms", methods: ["GET"], select: ["id", "location_id", "name", "pick_spot"], filters: active },
  { table: "spots", methods: ["GET"], select: ["id", "room_id", "name", "row", "col", "kind"], filters: active },
  { table: "closures", methods: ["GET"], select: ["id", "location_id", "from_on", "to_on", "reason"], filters: active },
  { table: "class_groups", methods: ["GET"], select: ["id", "name", "position"] },
  {
    table: "class_types",
    methods: ["GET"],
    select: ["id", "name", "kind", "level", "minutes", "icon", "about", "bring", "picture", "group_id", "wide_group_id", "drop_in_id", "age_from", "age_to", "position"],
    filters: [...active, { column: "kind", op: "in", value: ["class", "kids"] }],
  },
  { table: "instructors", methods: ["GET"], select: ["id", "name", "teaches", "bio", "photo", "position"], filters: active },
  // The public timetable: neither a private nor a children's class, and never who is in.
  {
    table: "sessions",
    methods: ["GET"],
    select: ["id", "class_type_id", "title", "level", "location_id", "room_id", "instructor_id", "usual_instructor_id", "substitute", "starts_at", "ends_at", "places", "online_places", "booked", "waiting", "opens_at", "members_open_at", "cancel_until", "list_cutoff_at", "list_on", "state"],
    filters: [{ column: "kind", op: "eq", value: "class" }, { column: "state", op: "in", value: ["planned", "taught", "cancelled"] }],
    filterable: ["location_id", "class_type_id", "instructor_id", "starts_at"],
  },
  {
    table: "membership_plans",
    methods: ["GET"],
    select: ["id", "name", "description", "price", "period", "period_count", "joining_fee", "minimum_periods", "minimum_total", "covers", "everywhere", "per_week", "per_month", "guardians_only", "pause_on", "pauses_a_year", "pause_min_periods", "pause_max_periods", "pause_notice_days", "pause_fee", "pause_moves_term", "sort"],
    filters: active,
  },
  { table: "plan_class_types", methods: ["GET"], select: ["id", "plan_id", "class_type_id"] },
  { table: "plan_locations", methods: ["GET"], select: ["id", "plan_id", "location_id"] },
  { table: "pack_products", methods: ["GET"], select: ["id", "name", "description", "price", "classes", "valid_days", "covers", "class_type_id", "group_id", "everywhere", "intro", "position"], filters: active },
  { table: "pack_product_locations", methods: ["GET"], select: ["id", "pack_product_id", "location_id"] },
  { table: "drop_ins", methods: ["GET"], select: ["id", "name", "price", "desk_only", "position"], filters: active },
  { table: "house_rules", methods: ["GET"], select: ["id", "version", "body", "published_at"], filters: [{ column: "state", op: "eq", value: "current" }] },

  // "Withdraw from contract", signed in or not: nothing is looked up, and the answer is the same for every address.
  // Behind the human check, twice a day an address, three an hour a visitor.
  withdrawEntry({ table: "withdrawal_notices" }),

  // ── signing in, and one's own rows ──
  {
    table: "people",
    methods: ["GET"],
    select: ["id", "name", "phone", "language", "minor", "home_location_id", "blocked_until", "reminders", "texts_ok"],
    claim: { verify: "email-link", email: "email", remember: { days: 30, idleDays: 7, setting: { days: setting("keep_signed_in_days"), idleDays: setting("idle_days") } } },
    humanCheck: true,
    download: true,
    guardians: {
      table: "guardian_links",
      guardian: "guardian_id",
      student: "child_id",
      state: { column: "state", active: "active", ended: "ended", invited: "invited" },
      proofs: { guardian: "guardian_proved_at", student: "child_accepted_at", office: "desk_confirmed_at" },
      ended: "ended_at",
      endedBy: "ended_by",
      expires: "invite_ends_at",
      minor: "minor",
    },
    forget: { columns: ["name", "email", "phone", "born_on", "photo"], copies: true },
  },
  { table: "people", methods: ["PATCH"], select: ["id", "name", "phone", "language", "home_location_id", "reminders", "texts_ok"], writable: ["name", "phone", "language", "home_location_id", "reminders", "texts_ok"], textConsent: TEXT_CONSENT, claimedBy: { table: "people", column: "id" }, level: "verified" },
  { table: "bookings", methods: ["GET"], select: ["id", "ref", "session_id", "way", "title", "location_id", "starts_at", "cancel_until", "promoted_free_until", "spot_id", "state", "total", "due", "promoted", "refilled", "excused"], ...mine, guardian: true },
  { table: "waiting_list", methods: ["GET"], select: ["id", "session_id", "location_id", "state", "joined_at", "offer_until", "why"], ...mine, guardian: true },
  { table: "rule_signatures", methods: ["GET"], select: ["id", "version", "signed_at"], ...mine, guardian: true },
  { table: "orders", methods: ["GET"], select: ["id", "ref", "state", "channel", "total", "vat", "currency", "paid_at", "early_use", "no_right", "refund"], ...mine },
  { table: "order_lines", methods: ["GET"], select: ["id", "order_id", "kind", "name", "classes", "valid_days", "amount"], visibleWith: { table: "orders", via: "order_id" }, level: "verified" },
  { table: "fees", methods: ["GET"], select: ["id", "ref", "title", "class_at", "amount", "due", "state", "due_on"], claimedBy: { table: "people", column: "payer_id" }, level: "verified", filters: [{ column: "state", op: "in", value: ["unpaid", "paid", "waived", "refunded"] }] },
  { table: "withdrawals", methods: ["GET"], select: ["id", "order_id", "received_at", "refund_by", "classes_used", "classes_sold", "kept", "refund", "refunded_at", "state"], ...mine },
  { table: "owed", methods: ["GET"], select: ["id", "ref", "had", "bank_charge", "amount", "due", "state", "created_at"], ...mine },
];
