/**
 * The timetable: the weekly slots, the days a location is closed, and the classes themselves.
 *
 * A class is made from its slot a few weeks ahead, or by hand. What holds for it is on its own row, worked out once from
 * the studio's, the location's and the kind of class's rules: when booking opens, until when a cancel is free, when the
 * waiting list stops, how many places the public may take. Whatever books reads the class and nothing else.
 *
 * `slot_on` is the day the slot stands for. With the slot it names one class, so a slot moved to another time moves its
 * class and never makes a second one, and a class moved by hand is still that day's.
 */
import { addOnLink, at, bool, choice, copied, createdAt, date, fk, flag, hhmm, id, int, money, opt, setting, stampNow, stampWho, table, text, type Table } from "../columns.ts";
import { EARNINGS } from "../add-ons.ts";
import { CLASS_KINDS, WEEKDAY_VALUES } from "./studio.ts";

export const TIMETABLE_SLOTS: Table = table(
  "timetable_slots",
  "Weekly class",
  "Weekly classes",
  [
    id,
    createdAt,
    fk("class_type_id", "class_types", "Kind of class"),
    fk("room_id", "rooms", "Room"),
    fk("location_id", "locations", "Location", true, { rules: { copy: { via: "room_id", from: "location_id", mode: "always" } } }),
    fk("instructor_id", "instructors", "Instructor", true),
    choice("weekday", "Weekday", WEEKDAY_VALUES),
    hhmm("starts", "Starts"),
    int("minutes", "Length (minutes)", { default: 50, rules: { validation: { min: 5, max: 480 } } }),
    int("places", "Places", { rules: { validation: { min: 1, max: 500 } } }),
    int("online_places", "Places bookable online", { ...opt, rules: { validation: { min: 0, max: 500 } } }),
    date("from_on", "From"),
    date("until_on", "Until", { ...opt, rules: { notBefore: { column: "from_on" } } }),
    // A change holds from this day: classes of earlier days stay as they are ("this and later classes").
    date("changes_from", "Change holds from", opt),
    bool("active", "Runs", true),
    text("made_by", 120, "Added by", { ...opt, rules: stampWho }),
  ],
);

/** Days with no classes: at one location, or everywhere. Typed in, or taken from a holiday calendar. */
export const CLOSURES: Table = table(
  "closures",
  "Closure",
  "Closures",
  [
    id,
    createdAt,
    // One location, or the whole studio: only the owner ticks that, and a manager's closure names a location of theirs.
    fk("location_id", "locations", "Location", true, { rules: { requiredWhen: { column: "everywhere", in: [false] } } }),
    bool("everywhere", "At every location", false),
    date("from_on", "From"),
    date("to_on", "To", { rules: { notBefore: { column: "from_on" } } }),
    text("reason", 120, "Reason", { rules: { personal: false } }),
    addOnLink("holiday_id", "holiday-calendars", "holidays", "Public holiday"),
    bool("active", "Closed", true),
    text("made_by", 120, "By", { ...opt, rules: stampWho }),
  ],
  { keyField: "reason" },
);

export const SESSION_STATES = { planned: "Planned", taught: "Taught", settled: "Settled", cancelled: "Cancelled" };

/** A booking rule of a class: its kind's own, else its location's, else the studio's. */
const level = (column: string) => [{ via: "class_type_id", column }, { via: "location_id", column }, setting(column)];
/**
 * How the weekly slots make the classes, so many weeks ahead: what a class takes from its slot, what a change by hand
 * keeps, which days are closed, where a class that could not be made is written down, and each rule worked out onto the
 * class. A class called off by hand, or one somebody booked, is left to a person.
 */
const TIMETABLE = {
  slots: { table: "timetable_slots", link: "slot_id", day: "slot_on", weekday: "weekday", starts: "starts", minutes: "minutes", from: "from_on", until: "until_on", active: "active", since: "changes_from", place: "location_id" },
  time: { start: "starts_at", end: "ends_at", byHand: "time_by_hand" },
  carries: [
    { byHand: "room_by_hand", columns: [{ column: "room_id", from: "room_id" }] },
    { byHand: "places_by_hand", columns: [{ column: "places", from: "places" }, { column: "online_places", from: "online_places" }] },
    { byHand: "kind_by_hand", columns: [{ column: "class_type_id", from: "class_type_id" }], kept: true },
  ],
  person: { column: "instructor_id", from: "instructor_id", usual: "usual_instructor_id" },
  ahead: setting("weeks_ahead"),
  state: { column: "state", open: "planned", cancelled: "cancelled" },
  held: ["booked", "waiting"],
  place: "location_id",
  closures: { table: "closures", from: "from_on", to: "to_on", active: "active", place: "location_id" },
  refusals: {
    table: "slot_refusals", link: "slot_id", day: "slot_on", reason: "reason", detail: "detail", seen: "seen",
    reasons: [{ resource: "instructor_id", value: "instructor" }, { resource: "room_id", value: "room" }], other: "other",
  },
  refresh: ["instructor_id"],
  rules: [
    { column: "opens_at", opens: { days: level("open_days"), weekly: { when: setting("opening"), is: "weekly", weekday: setting("release_day"), time: setting("release_time") } } },
    { column: "members_open_at", of: "opens_at", hoursBefore: [setting("members_earlier_hours")] },
    { column: "cancel_until", hoursBefore: level("cancel_hours"), neverEarlier: true },
    { column: "list_cutoff_at", hoursBefore: level("list_cutoff_hours") },
    { column: "list_on", takes: [{ via: "class_type_id", column: "list_on" }] },
    { column: "age_from", takes: [{ via: "class_type_id", column: "age_from" }] },
    { column: "age_to", takes: [{ via: "class_type_id", column: "age_to" }] },
    { column: "group_id", takes: [{ via: "class_type_id", column: "group_id" }] },
    { column: "wide_group_id", takes: [{ via: "class_type_id", column: "wide_group_id" }] },
    { column: "fee_applies", takes: [setting("fee_applies")] },
    { column: "fee_amount", takes: [setting("fee_amount")] },
    { column: "online_places", of: "places", less: [{ via: "class_type_id", column: "kept_for_walk_ins" }] },
  ],
};

/** Nothing to write: a division by nothing is empty. */
const NOTHING = { div: [1, 0] };
const zero = (column: string) => ({ coalesce: [column, 0] });

export const SESSIONS: Table = table(
  "sessions",
  "Class",
  "Classes",
  [
    id,
    createdAt,
    // Where it came from: its slot and the day it stands for; both empty for one made by hand.
    fk("slot_id", "timetable_slots", "Weekly class", true),
    date("slot_on", "Day of the weekly class", opt),
    fk("class_type_id", "class_types", "Kind of class"),
    // The kind of class as it was when this one was made.
    text("title", 80, "Class", { ...opt, rules: { personal: false, ...copied("class_type_id", "name") } }),
    choice("kind", "Booked as", CLASS_KINDS, { ...opt, rules: copied("class_type_id", "kind") }),
    text("level", 40, "Level", { ...opt, rules: copied("class_type_id", "level") }),
    // As its kind has them now (`rules` above): a group made after the timetable covers the classes already in it.
    fk("group_id", "class_groups", "Group", true),
    fk("wide_group_id", "class_groups", "Wider group", true),
    fk("drop_in_id", "drop_ins", "Single class price", true, { rules: copied("class_type_id", "drop_in_id") }),
    money("drop_in_price", "Price for one class", { ...opt, rules: copied("drop_in_id", "price") }),
    bool("drop_in_desk_only", "Sold at the desk only", false, { nullable: true, rules: copied("drop_in_id", "desk_only") }),
    bool("free", "Free", false, { nullable: true, rules: copied("class_type_id", "free") }),
    // As its kind has them now (`rules` above), so ages set later count for the classes there are.
    int("age_from", "From age", opt),
    int("age_to", "To age", opt),
    // Booked on the page: an ordinary class, and a children's class that says its ages. One without them is the desk's.
    int("open_online", "Bookable online", { default: 0, rules: { formula: { if: [{ or: [{ eq: ["kind", "class"] }, { and: [{ eq: ["kind", "kids"] }, { gte: ["age_from", 0] }, { gte: ["age_to", 0] }] }] }, 1, 0] } } }),
    fk("room_id", "rooms", "Room"),
    fk("location_id", "locations", "Location", true, { rules: { copy: { via: "room_id", from: "location_id", mode: "always" } } }),
    fk("instructor_id", "instructors", "Instructor", true),
    // Whom a substitute stands in for: members read "with Anna (sub)".
    fk("usual_instructor_id", "instructors", "Usually with", true),
    int("substitute", "A substitute teaches it", { default: 0, rules: { formula: { if: [{ or: [{ isNull: "usual_instructor_id" }, { same: ["usual_instructor_id", "instructor_id"] }] }, 0, 1] } } }),
    at("starts_at", "Starts"),
    at("ends_at", "Ends", { rules: { notBefore: { column: "starts_at" } } }),
    int("places", "Places", { rules: { validation: { min: 1, max: 500 } } }),
    int("online_places", "Places bookable online", { ...opt, rules: { validation: { min: 0, max: 500 } } }),
    // The room's spots in order on that day, where members pick one. Adminium writes it; empty in every other room.
    int("usable", "Spots in order", opt),
    // ── the booking rules, as they are for this class ──
    at("opens_at", "Booking opens", opt),
    at("members_open_at", "Booking opens for members", opt),
    at("cancel_until", "Free to cancel until", opt),
    at("list_cutoff_at", "Waiting list stops", opt),
    bool("list_on", "Has a waiting list", true),
    int("fee_applies", "The flat fee applies", { default: 0 }),
    money("fee_amount", "Flat fee", { default: 0 }),
    // ── changed by hand: a change of the weekly class leaves these alone ──
    bool("time_by_hand", "Time changed by hand", false),
    bool("room_by_hand", "Room changed by hand", false),
    bool("places_by_hand", "Places changed by hand", false),
    bool("kind_by_hand", "Kind of class changed by hand", false),
    text("change_note", 200, "Why it changed", opt),
    // ── its life ──
    choice("state", "Status", SESSION_STATES, { default: "planned", tones: { planned: "info", taught: "pos", settled: "neutral", cancelled: "danger" } }),
    at("taught_at", "Marked taught", { ...opt, rules: stampNow("state", ["taught"]) }),
    at("cancelled_at", "Cancelled", { ...opt, rules: stampNow("state", ["cancelled"]) }),
    text("cancelled_by", 120, "Cancelled by", { ...opt, rules: { stamp: { set: "user-name", on: { column: "state", values: ["cancelled"] } } } }),
    bool("tell_members", "Tell the members", true),
    // Corrections end: the pay line is written and nothing of the class moves again.
    at("settles_at", "Corrections until", { ...opt, rules: { stamp: { set: { moment: { column: "ends_at", plus: { hours: setting("settle_hours") } } }, on: { columns: ["ends_at"] } } } }),
    // ── who is in ──
    int("booked", "Booked", { default: 0, rules: { rollup: { from: "bookings", via: "session_id", sum: "holds_place" } } }),
    // What a page counts: the places left online are the smaller of what is left online and what is left at all.
    int("booked_online", "Booked online", { default: 0, rules: { rollup: { from: "bookings", via: "session_id", sum: "holds_online_place" } } }),
    int("offered", "Places offered to the list", { default: 0, rules: { rollup: { from: "waiting_list", via: "session_id", count: true, where: { column: "state", eq: "offered" } } } }),
    int("waiting", "On the waiting list", { default: 0, rules: { rollup: { from: "waiting_list", via: "session_id", count: true, where: { column: "state", eq: "waiting" } } } }),
    int("came", "Came", { default: 0, rules: { rollup: { from: "bookings", via: "session_id", count: true, where: { column: "state", eq: "attended" } } } }),
    // Counted by the instructor, when nobody was checked in or the door missed somebody.
    int("heads_counted", "People, counted by hand", { ...opt, rules: { validation: { min: 0, max: 500 } } }),
    int("heads", "People", { default: 0, rules: { formula: { coalesce: ["heads_counted", zero("came")] } } }),
    // ── what it pays its instructor: the pay rule's figures, as they were ──
    fk("pay_rule_id", "pay_rules", "Pay rule", true, { rules: { copy: { via: "instructor_id", from: "pay_rule_id", mode: "always" } } }),
    text("payee_code", 40, "Payee code", { ...opt, rules: { copy: { via: "instructor_id", from: "payee_code", mode: "always" } } }),
    bool("pay_employed", "Paid by payroll", false, { nullable: true, rules: { copy: { via: "instructor_id", from: "employed", mode: "always" } } }),
    choice("pay_basis", "Paid", { base: "Base, and by heads", scale: "By a pay table" }, { ...opt, rules: { copy: { via: "pay_rule_id", from: "basis", mode: "always" } } }),
    money("pay_base", "Base", { ...opt, rules: { copy: { via: "pay_rule_id", from: "base", mode: "always" } } }),
    money("pay_per_head", "For each person", { ...opt, rules: { copy: { via: "pay_rule_id", from: "per_head", mode: "always" } } }),
    int("pay_above", "Counted above (people)", { ...opt, rules: { copy: { via: "pay_rule_id", from: "above", mode: "always" } } }),
    money("pay_bonus", "Bonus", { ...opt, rules: { copy: { via: "pay_rule_id", from: "bonus", mode: "always" } } }),
    int("pay_bonus_from", "Bonus from (people)", { ...opt, rules: { copy: { via: "pay_rule_id", from: "bonus_from", mode: "always" } } }),
    fk("pay_scale_id", "pay_scales", "Pay by heads", true, { rules: { copy: { via: "pay_rule_id", from: "scale_id", mode: "always" } } }),
    fk("pay_step_id", "pay_steps", "Step of the pay table", true, {
      rules: { band: { table: "pay_steps", min: "from_heads", value: "heads", scope: [{ column: "scale_id", equals: "pay_scale_id" }], over: "empty" } },
    }),
    money("pay_step", "Pays by the step", { ...opt, rules: { copy: { via: "pay_step_id", from: "amount", mode: "always" } } }),
    // No figures to pay by: said on Today before the class runs, and never paid as nothing.
    int("pay_missing", "No pay rule", { default: 0, rules: { formula: { if: [{ or: [{ isNull: "instructor_id" }, { eq: ["pay_employed", true] }] }, 0, { if: [{ isNull: "pay_above" }, 1, 0] }] } } }),
    money("pay", "Pays", {
      ...opt,
      rules: {
        formula: {
          if: [
            { or: [{ isNull: "pay_above" }, { eq: ["pay_employed", true] }] },
            NOTHING,
            {
              if: [
                { eq: ["pay_basis", "scale"] },
                zero("pay_step"),
                {
                  add: [
                    zero("pay_base"),
                    { mul: [zero("pay_per_head"), { max: [0, { sub: [zero("heads"), zero("pay_above")] }] }] },
                    { if: [{ and: [{ gt: [zero("pay_bonus_from"), 0] }, { gte: [zero("heads"), zero("pay_bonus_from")] }] }, zero("pay_bonus"), 0] },
                  ],
                },
              ],
            },
          ],
        },
      },
    }),
    // A line is written for a class that pays something to somebody with a payee's code. Without one the class settles all the same.
    int("pays_line", "Writes a pay line", { default: 0, rules: { formula: { if: [{ isNull: "payee_code" }, 0, { if: [{ gt: [zero("pay"), 0] }, 1, 0] }] } } }),
    // Settled while Earnings had nobody to credit: the owner names the payee later, and the line is written then.
    text("pay_late_code", 40, "Payee code for a late pay line", opt),
    flag("pays_late", "Pay line can still be written", { and: [{ eq: ["state", "settled"] }, { gt: [zero("pay"), 0] }] }),
    bool("pay_elsewhere", "Paid another way", false),
    text("currency", 3, "Currency", { ...opt, rules: { default: { from: setting("currency") } } }),
  ],
  {
    keyField: "title",
    unique: [["slot_id", "slot_on"]],
    // Nobody teaches two classes at once, and a room holds one.
    occupies: { resource: ["instructor_id", "room_id"], start: "starts_at", end: "ends_at", countWhere: { column: "state", values: ["planned", "taught", "settled"] } },
    timetable: TIMETABLE,
    // The instructor's line in Earnings, once: at the end of the corrections, never while the count can still move.
    postings: [
      {
        id: "class-pay",
        into: { addOn: "earnings", ledger: "earnings", action: "credit" },
        needs: EARNINGS,
        only: { column: "pays_line", eq: 1 },
        post: { on: { to: ["settled"] } },
        map: { code: "payee_code", amount: "pay", on: "starts_at", kind: { value: "share" }, label: "title", currency: "currency" },
      },
      // The same line, for a payee who came after the class settled. Earnings takes one line a class: a second is refused.
      {
        id: "class-pay-late",
        into: { addOn: "earnings", ledger: "earnings", action: "credit" },
        needs: EARNINGS,
        only: { column: "pays_late", eq: 1 },
        post: { on: { column: "pay_late_code", set: true } },
        map: { code: "pay_late_code", amount: "pay", on: "starts_at", kind: { value: "share" }, label: "title", currency: "currency" },
      },
    ],
  },
);

/** A class the timetable could not make, and why: shown to the manager until it is seen, never dropped. */
export const SLOT_REFUSALS: Table = table(
  "slot_refusals",
  "Class not made",
  "Classes not made",
  [
    id,
    createdAt,
    fk("slot_id", "timetable_slots", "Weekly class"),
    fk("location_id", "locations", "Location", true, { rules: copied("slot_id", "location_id") }),
    date("slot_on", "Day"),
    choice("reason", "Why", { instructor: "The instructor has another class then", room: "The room is taken then", other: "Another rule refused it" }),
    text("detail", 200, "Detail", opt),
    bool("seen", "Seen", false),
  ],
  { unique: [["slot_id", "slot_on"]] },
);

export const TIMETABLE_TABLES: Table[] = [TIMETABLE_SLOTS, CLOSURES, SESSIONS, SLOT_REFUSALS];
