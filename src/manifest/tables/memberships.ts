/**
 * Memberships: the plans, what each covers and where, and Adminium's mirror of who holds one.
 *
 * Adminium keeps each membership in its own record and writes the two tables named in `../memberships.ts`: one row a
 * membership and one a period paid or owed. Nobody else writes a column it names there.
 *
 * A child's membership is the child's: they are the member (`person_id`), and their guardian is who pays (`payer_id`).
 */
import { at, bool, choice, createdAt, date, fk, id, int, money, opt, stampNow, table, text, KEPT_FOR_TAX, type Table } from "../columns.ts";
import { MORE_ROOM } from "../outbox-room.ts";
import { l } from "../labels.ts";

export const PLAN_PERIODS = { day: "Daily", week: "Weekly", month: "Monthly", year: "Yearly" };
/** A membership's status, as Adminium writes it. */
export const MEMBER_STATUSES = {
  pending: "Sign-up open",
  scheduled: "Starts later",
  trial: "Trial",
  active: "Current",
  past_due: "Past due",
  lapsed: "Lapsed",
  paused: "Paused",
  ending: "Ending",
  ended: "Ended",
};
export const MEMBER_WAYS = { provider: "Charged by the payment service", link: "Pay link", trial: "Free trial, no card" };
export const PERIOD_KINDS = { period: "Period", difference: "Upgrade difference", fee: "Joining fee", trial: "Free trial" };
export const PERIOD_STATES = { due: "Payment due", paid: "Paid", refunded: "Refunded", disputed: "Disputed", void: "Void" };

const zero = (column: string) => ({ coalesce: [column, 0] });

export const MEMBERSHIP_PLANS: Table = table(
  "membership_plans",
  "Membership plan",
  "Membership plans",
  [
    id,
    createdAt,
    text("name", 80, "Name", { rules: { personal: false } }),
    text("description", 300, "What it gives", { ...opt, rules: { personal: false } }),
    money("price", "Price", { rules: { validation: { min: 1 } } }),
    choice("period", "Billed", PLAN_PERIODS, { default: "month" }),
    int("period_count", "Every (periods)", { default: 1, rules: { validation: { min: 1, max: 12 } } }),
    money("joining_fee", "Joining fee", { ...opt, rules: { validation: { min: 0.01 } } }),
    int("minimum_periods", "Minimum term (periods)", { ...opt, rules: { validation: { min: 1, max: 60 } } }),
    int("max_periods", "Ends after (periods)", { ...opt, rules: { validation: { min: 1, max: 120 } } }),
    int("trial_days", "Free trial (days)", { ...opt, rules: { validation: { min: 1, max: 90 } } }),
    // What the whole minimum term comes to, said beside the price.
    money("minimum_total", "Total for the minimum term", { ...opt, rules: { formula: { add: [{ mul: ["price", "minimum_periods"] }, zero("joining_fee")] } } }),
    // ── what it covers ──
    choice("covers", "Covers", { all: "Every class but children's and privates", chosen: "The kinds of class chosen" }, { default: "all" }),
    bool("everywhere", "At every location", true),
    int("per_week", "Classes a week", { ...opt, rules: { validation: { min: 1, max: 100 } } }),
    int("per_month", "Classes a month", { ...opt, rules: { validation: { min: 1, max: 400 } } }),
    bool("guardians_only", "For children, joined by a guardian", false),
    // Booked so many days ahead with this plan; empty: as the class says.
    int("open_days", "Bookable ahead (days)", { ...opt, rules: { validation: { min: 1, max: 365 } } }),
    // ── a pause the member may make themself ──
    bool("pause_on", "Members may pause it", false),
    int("pauses_a_year", "Pauses a year", { ...opt, rules: { validation: { min: 1, max: 12 }, requiredWhen: { column: "pause_on", in: [true] } } }),
    int("pause_min_periods", "Shortest pause (periods)", { ...opt, rules: { validation: { min: 1, max: 12 } } }),
    int("pause_max_periods", "Longest pause (periods)", { ...opt, rules: { validation: { min: 1, max: 12 }, requiredWhen: { column: "pause_on", in: [true] } } }),
    int("pause_notice_days", "Notice for a pause (days)", { ...opt, rules: { validation: { min: 0, max: 90 } } }),
    money("pause_fee", "Fee for a pause", { ...opt, rules: { validation: { min: 0.01 } } }),
    bool("pause_moves_term", "A pause moves the end of the minimum term", false),
    bool("active", "On sale", true),
    int("sort", "Position", { default: 0 }),
  ],
  { keyField: "name" },
);

/** The kinds of class a plan covers, where it does not cover them all. */
export const PLAN_CLASS_TYPES: Table = table(
  "plan_class_types",
  "Class a plan covers",
  "Classes plans cover",
  [id, fk("plan_id", "membership_plans", "Membership plan"), fk("class_type_id", "class_types", "Kind of class")],
  { unique: [["plan_id", "class_type_id"]] },
);
/** Where a plan is valid, when not everywhere. */
export const PLAN_LOCATIONS: Table = table(
  "plan_locations",
  "Location a plan is valid at",
  "Locations plans are valid at",
  [id, fk("plan_id", "membership_plans", "Membership plan"), fk("location_id", "locations", "Location")],
  { unique: [["plan_id", "location_id"]] },
);

export const MEMBERSHIPS: Table = table(
  "memberships",
  "Membership",
  "Memberships",
  [
    id,
    fk("person_id", "people", "Member"),
    // Who the contract is with and who pays, when it is not the member: a child's guardian.
    fk("payer_id", "people", "Paid by", true),
    // The payer's address. Empty once they are erased.
    text("email", 254, "E-mail", { ...opt, semantic: "email" }),
    fk("plan_id", "membership_plans", "Plan"),
    fk("next_plan_id", "membership_plans", "Next plan", true),
    choice("status", "Status", MEMBER_STATUSES, {
      default: "pending",
      tones: { pending: "info", scheduled: "info", trial: "info", active: "pos", past_due: "warn", lapsed: "danger", paused: "neutral", ending: "warn", ended: "neutral" },
    }),
    // Without the wish to start at once it starts after the withdrawal period, and nothing is paid before.
    at("starts_at", "Starts", opt),
    date("paid_through", "Paid up to", opt),
    at("renews_at", "Renews", opt),
    at("trial_ends_at", "Trial ends", opt),
    at("pauses_at", "Pauses from", opt),
    at("price_moves_at", "New price from", opt),
    choice("way", "Pays with", MEMBER_WAYS, { default: "provider" }),
    text("legal_version", 40, "Legal texts version", opt),
    at("terms_accepted_at", "Terms accepted", opt),
    bool("early_start", "Asked to start within the withdrawal period", false),
    { ...createdAt, ref: "joined_at", label: l("Joined") },
    at("ended_at", "Ended", { ...opt, rules: stampNow("status", ["ended", "lapsed"]) }),
    // ── the studio's own ──
    // Where it was sold, and how: a sale made at the desk carries no online withdrawal.
    // Bought on the page: their home location, as it is then.
    fk("location_id", "locations", "Sold at", true, { rules: { copy: { via: "person_id", from: "home_location_id" } } }),
    choice("channel", "Joined", { online: "Online", link: "By a purchase link from the desk", desk: "At the desk" }, { default: "online" }),
    // The language its e-mails are written in. A child is given their guardian's when they are added.
    text("language", 16, "Language", { ...opt, rules: { copy: { via: "person_id", from: "language", mode: "always", follow: true } } }),
    int("mail_distance", "E-mail: joined online", { ...opt, rules: { formula: { if: [{ eq: ["channel", "desk"] }, { div: [1, 0] }, 1] } } }),
    int("mail_early", "E-mail: asked to start early", { ...opt, rules: { formula: { if: [{ eq: ["early_start", true] }, 1, { div: [1, 0] }] } } }),
    text("staff_note", 500, "Note for the studio (no health details)", { ...opt, rules: { personal: true } }),
  ],
  { keyField: "email" },
);

export const MEMBERSHIP_PERIODS: Table = table(
  "membership_periods",
  "Membership payment",
  "Membership payments",
  [
    id,
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "MP-", length: 6 } } }),
    fk("membership_id", "memberships", "Membership"),
    fk("person_id", "people", "Member", true, { rules: { copy: { via: "membership_id", from: "person_id" } } }),
    fk("plan_id", "membership_plans", "Plan", true),
    text("plan_name", 80, "Plan's name", { ...opt, rules: { personal: false, copy: { via: "plan_id", from: "name" } } }),
    fk("location_id", "locations", "Sold at", true, { rules: { copy: { via: "membership_id", from: "location_id" } } }),
    choice("kind", "Kind", PERIOD_KINDS, { default: "period" }),
    date("starts_on", "From"),
    date("ends_on", "To"),
    money("amount", "Amount", { default: 0 }),
    money("due", "Still to pay", { default: 0 }),
    choice("state", "Payment state", PERIOD_STATES, { default: "due", tones: { due: "warn", paid: "pos", refunded: "neutral", disputed: "danger", void: "neutral" } }),
    text("holder_email", 254, "Payer's e-mail", { ...opt, semantic: "email", rules: { copy: { via: "membership_id", from: "email", mode: "always" } } }),
    ...(MORE_ROOM
      ? [
          text("language", 16, "Language", { ...opt, rules: { copy: { via: "membership_id", from: "language", mode: "always" } } }),
          int("returned", "Taken back by the bank", { default: 0, rules: { rollup: { from: "money_events", via: "period_id", count: true, where: { column: "kind", eq: "dispute_lost" } } } }),
          int("came_back", "The payment was taken back", { ...opt, rules: { formula: { if: [{ gt: ["returned", 0] }, 1, 0] }, announce: true } }),
        ]
      : []),
    createdAt,
  ],
  { keyField: "ref", keep: KEPT_FOR_TAX },
);

/** Each pause of a membership: what "so many a year" is counted from, and its fee. */
export const PAUSES: Table = table(
  "pauses",
  "Pause",
  "Pauses",
  [
    id,
    createdAt,
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "PS-", length: 6 } } }),
    fk("membership_id", "memberships", "Membership"),
    fk("location_id", "locations", "Sold at", true, { rules: { copy: { via: "membership_id", from: "location_id" } } }),
    date("from_on", "From"),
    date("until_on", "Until", { rules: { notBefore: { column: "from_on" } } }),
    choice("asked_by", "Asked by", { member: "The member", desk: "The studio" }, { default: "member" }),
    // A pause with a fee starts once the fee is paid.
    money("fee", "Fee", { default: 0 }),
    money("paid", "Paid", { default: 0, rules: { rollup: { from: "payments", via: "pause_id", sum: "amount", where: { column: "voided", eq: false } } } }),
    money("due", "Still to pay", { default: 0, rules: { formula: { max: [0, { sub: [zero("fee"), zero("paid")] }] } } }),
    text("payer_email", 254, "Payer's e-mail", { ...opt, semantic: "email", rules: { copy: { via: "membership_id", from: "email", mode: "always" } } }),
    text("language", 16, "Language", { ...opt, rules: { copy: { via: "membership_id", from: "language", mode: "always" } } }),
    choice("state", "Status", { unpaid: "Fee to pay", booked: "Booked", running: "Running", over: "Over", dropped: "Dropped" }, {
      default: "booked",
      tones: { unpaid: "warn", booked: "info", running: "neutral", over: "neutral", dropped: "neutral" },
    }),
    at("ended_at", "Ended", { ...opt, rules: stampNow("state", ["over", "dropped"]) }),
  ],
  { keyField: "ref" },
);

export const MEMBERSHIP_TABLES: Table[] = [MEMBERSHIP_PLANS, PLAN_CLASS_TYPES, PLAN_LOCATIONS, MEMBERSHIPS, MEMBERSHIP_PERIODS, PAUSES];
