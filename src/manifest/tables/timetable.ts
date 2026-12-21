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
import { at, bool, choice, copied, createdAt, date, fk, flag, hhmm, id, int, money, opt, setting, stampNow, stampWho, table, text, type Table } from "../columns.ts";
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
    bool("active", "Runs", true),
    text("made_by", 120, "Added by", { ...opt, rules: stampWho }),
  ],
);

/** Days with no classes: at one location, or everywhere. */
export const CLOSURES: Table = table(
  "closures",
  "Closure",
  "Closures",
  [
    id,
    createdAt,
    fk("location_id", "locations", "Location (empty: all of them)", true),
    date("from_on", "From"),
    date("to_on", "To", { rules: { notBefore: { column: "from_on" } } }),
    text("reason", 120, "Reason", { rules: { personal: false } }),
    bool("active", "Closed", true),
    text("made_by", 120, "By", { ...opt, rules: stampWho }),
  ],
  { keyField: "reason" },
);

export const SESSION_STATES = { planned: "Planned", taught: "Taught", settled: "Settled", cancelled: "Cancelled" };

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
    fk("group_id", "class_groups", "Group", true, { rules: copied("class_type_id", "group_id") }),
    fk("wide_group_id", "class_groups", "Wider group", true, { rules: copied("class_type_id", "wide_group_id") }),
    fk("drop_in_id", "drop_ins", "Single class price", true, { rules: copied("class_type_id", "drop_in_id") }),
    money("drop_in_price", "Price for one class", { ...opt, rules: copied("drop_in_id", "price") }),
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
    // A line is written for a class that pays something to somebody with a payee.
    flag("pays_line", "Writes a pay line", { gt: [zero("pay"), 0] }),
    text("currency", 3, "Currency", { ...opt, rules: { default: { from: setting("currency") } } }),
  ],
  {
    keyField: "title",
    unique: [["slot_id", "slot_on"]],
    // Nobody teaches two classes at once. That a room holds one class at a time waits for a second resource (`pending.ts`).
    occupies: { resource: "instructor_id", start: "starts_at", end: "ends_at", countWhere: { column: "state", values: ["planned", "taught", "settled"] } },
    // The instructor's line in Earnings, once: at the end of the corrections, never while the count can still move.
    postings: [
      {
        id: "class-pay",
        into: { addOn: "earnings", ledger: "earnings", action: "credit" },
        needs: EARNINGS,
        only: { column: "pays_line", eq: 1 },
        post: { on: { to: ["settled"] } },
        map: { code: "payee_code", amount: "pay", on: "starts_at", kind: { value: "class" }, label: "title", currency: "currency" },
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
