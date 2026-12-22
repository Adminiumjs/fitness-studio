/**
 * Booking a place, waiting for one, coming to class, and what a late cancel or a missed class leaves behind.
 *
 *   - One standing booking a person and class (`stands`). A cancel in time gives everything back, so booking again is a
 *     new row; a late cancel keeps what paid, still stands, and may be taken back on its own row.
 *   - Every place is booked by Adminium's own door (`BOOK`): what the person holds pays for it, in the same save.
 *   - `booked_by_id` is who pressed; `payer_id` is whose membership or pack pays. A class mail never goes to the payer for
 *     being the payer: a parent who still pays may follow the child no longer.
 *   - A booking says how it is paid (`way`): a membership, a pack, a single price, or nothing. A pack is spent as a code
 *     on the booking (Offers), in the same save as the place, and given back by the save that cancels it in time.
 *   - The flat fee is for a membership's booking alone. With a pack or a single price the class itself is what is lost,
 *     and a place that is filled again gives it back.
 *   - Nobody's reason is kept: an excused booking says yes, and nothing more.
 */
import { BOOK } from "../book.ts";
import { addOnLink, at, bool, choice, clientKey, copied, createdAt, date, fk, flag, followed, id, int, money, opt, reduction, setting, stampNow, stampWho, table, text, type Table } from "../columns.ts";
import { PACKS } from "../add-ons.ts";

export const BOOKING_STATES = {
  held: "Being paid",
  booked: "Booked",
  attended: "Came",
  no_show: "Missed",
  cancelled: "Cancelled",
  late_cancelled: "Cancelled late",
  class_cancelled: "Class cancelled",
  lapsed: "Let go",
};
export const WAYS = { membership: "Membership", pack: "Pack", single: "Single price", free: "Free" };

/** No value at all: a formula has no other word for it. */
const NOTHING = { div: [1, 0] };
const zero = (column: string) => ({ coalesce: [column, 0] });
const eq = (column: string, value: string | number | boolean) => ({ eq: [column, value] });
/** The states in which a booking takes a place of its class. */
export const TAKES_A_PLACE = ["held", "booked", "attended", "no_show"];

export const BOOKINGS: Table = table(
  "bookings",
  "Booking",
  "Bookings",
  [
    id,
    createdAt,
    // The page's own key for one press, kept hashed by Adminium.
    { ...clientKey, maxLength: 64 },
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "BO-", length: 6 } } }),
    fk("session_id", "sessions", "Class"),
    fk("person_id", "people", "For"),
    // Who booked it: the person, or their guardian.
    fk("booked_by_id", "people", "Booked by", true),
    // Whose membership or pack pays, and whose fee it would be.
    fk("payer_id", "people", "Paid for by", true),
    // The payer's link to the person, when they are two: an ended link makes no fee.
    fk("payer_link_id", "guardian_links", "Guardian link of the payer", true, {
      rules: { linkBy: { table: "guardian_links", on: [{ column: "guardian_id", equals: "payer_id" }, { column: "child_id", equals: "person_id" }] } },
    }),
    flag("pays_themself", "Pays for themself", { same: ["payer_id", "person_id"] }),
    choice("way", "Paid with", WAYS),
    fk("membership_id", "memberships", "Membership", true),
    // ── the class as the booking reads it ──
    fk("location_id", "locations", "Location", true, { rules: { copy: { via: "session_id", from: "location_id", mode: "always", follow: true } } }),
    // Who teaches it now: whoever reads a special answer of the person is reached through this link and no other.
    fk("instructor_id", "instructors", "Instructor", true, { rules: followed("session_id", "instructor_id") }),
    fk("class_type_id", "class_types", "Kind of class", true, { rules: copied("session_id", "class_type_id") }),
    fk("group_id", "class_groups", "Group", true, { rules: copied("session_id", "group_id") }),
    fk("wide_group_id", "class_groups", "Wider group", true, { rules: copied("session_id", "wide_group_id") }),
    text("title", 80, "Class", { ...opt, rules: { personal: false, ...copied("session_id", "title") } }),
    at("starts_at", "Starts", { ...opt, rules: { copy: { via: "session_id", from: "starts_at", mode: "always", follow: true } } }),
    at("ends_at", "Ends", { ...opt, rules: followed("session_id", "ends_at") }),
    at("cancel_until", "Free to cancel until", { ...opt, rules: { copy: { via: "session_id", from: "cancel_until", mode: "always", follow: true } } }),
    // Moved up from the list inside the late window: free to cancel until this moment, whatever the class says.
    at("promoted_free_until", "Moved up: free to cancel until", opt),
    // ── the spot ──
    fk("spot_id", "spots", "Spot", true),
    int("spot_number", "Spot number", { ...opt, rules: { copy: { via: "spot_id", from: "number", mode: "always" } } }),
    text("spot_name", 8, "Spot (name)", { ...opt, rules: { personal: false, copy: { via: "spot_id", from: "name", mode: "always" } } }),
    // Its number while the booking takes a place, else empty: two bookings of a class never share one.
    int("spot_taken", "Spot taken", { ...opt, rules: { formula: { if: [{ or: TAKES_A_PLACE.map((state) => eq("state", state)) }, "spot_number", { div: [1, 0] }] } } }),
    // ── its life ──
    choice("state", "Status", BOOKING_STATES, {
      default: "booked",
      tones: { held: "warn", booked: "info", attended: "pos", no_show: "danger", cancelled: "neutral", late_cancelled: "warn", class_cancelled: "neutral", lapsed: "neutral" },
    }),
    // 1 while it has not given everything back, else empty: with the person and the class it names one row.
    int("stands", "Stands", { ...opt, rules: { formula: { if: [eq("gives_back", 1), { div: [1, 0] }, 1] } } }),
    // The late cancel this booking took the place of.
    fk("fills", "bookings", "Takes the place of", true),
    int("holds_place", "Takes a place", { default: 0, rules: { formula: { if: [{ or: TAKES_A_PLACE.map((state) => eq("state", state)) }, 1, 0] } } }),
    int("holds_online_place", "Takes a place bookable online", {
      default: 0,
      rules: { formula: { if: [{ and: [{ or: TAKES_A_PLACE.map((state) => eq("state", state)) }, { neq: ["channel", "desk"] }] }, 1, 0] } },
    }),
    choice("channel", "Booked through", { online: "Online", desk: "Front desk", list: "Waiting list" }, { default: "online" }),
    text("made_by", 120, "Made at the desk by", { ...opt, rules: stampWho }),
    at("held_until", "Held until", { ...opt, rules: { stamp: { set: { addMinutes: { minutes: setting("hold_minutes") } }, on: { column: "state", values: ["held"] } } } }),
    at("booked_at", "Booked", { ...opt, rules: stampNow("state", ["booked"]) }),
    at("ended_at", "Cancelled", { ...opt, rules: stampNow("state", ["cancelled", "late_cancelled", "class_cancelled"]) }),
    // ── coming to class: the move to "came" is the check-in, once. ──
    choice("came_by", "Let in by", { desk: "Front desk", kiosk: "Tablet", instructor: "Instructor" }, opt),
    fk("device_id", "devices", "Tablet", true),
    at("came_at", "Came at", { ...opt, rules: stampNow("state", ["attended"]) }),
    text("let_in_by", 120, "Let in by (name)", { ...opt, rules: { stamp: { set: "user-name", on: { column: "state", values: ["attended"] } } } }),
    bool("promoted", "Moved up from the waiting list", false),
    // The place of a late cancel was taken by somebody else: nothing is lost and no mark counts.
    bool("refilled", "Its place was filled again", false),
    bool("excused", "Excused", false),
    // "I have a reason I can show", said with the cancel, and never which. While nobody has answered, no fee is asked for.
    at("excused_asked_at", "Has a reason to show", opt),
    at("excuse_refused_at", "Reason not accepted", opt),
    flag("reason_open", "Reason still to answer", {
      and: [{ gt: [{ if: [{ isNull: "excused_asked_at" }, 0, 1] }, 0] }, { gt: [{ if: [{ isNull: "excuse_refused_at" }, 1, 0] }, 0] }, { neq: ["excused", true] }],
    }),
    // Why the desk set a rule aside when it booked.
    text("override_reason", 200, "Why a rule was set aside", opt),
    // ── the pass: valid from a while before the class to its end, at its location. No list shows it. ──
    text("pass_code", 20, "Pass", { ...opt, unique: true, rules: { code: { length: 16, hiddenFromStaff: true, renew: { on: { column: "state", values: ["booked"] } } }, secret: true } }),
    // ── money ──
    money("list_price", "Price", { ...opt, rules: copied("session_id", "drop_in_price") }),
    // What there is to pay before a pack: nothing with a membership, or free.
    money("price", "To pay", { default: 0, rules: { formula: { if: [{ or: [eq("way", "single"), eq("way", "pack")] }, zero("list_price"), 0] } } }),
    reduction("line_discount", "Reduction on the class"),
    reduction("discount", "Reductions"),
    money("total", "Total", { default: 0, rules: { formula: { max: [0, { sub: [zero("price"), zero("discount")] }] } } }),
    money("paid", "Paid", { default: 0, rules: { rollup: { from: "payments", via: "booking_id", sum: "amount", where: { column: "voided", eq: false } } } }),
    money("due", "Still to pay", { default: 0, rules: { formula: { max: [0, { sub: [zero("total"), zero("paid")] }] } } }),
    // Payable online: while the place is held, or afterwards for a class the desk booked and sent a link for.
    flag("pay_open", "Payable online", { and: [{ or: [eq("state", "held"), { and: [eq("state", "booked"), eq("channel", "desk")] }] }, { gt: [{ sub: [zero("total"), zero("paid")] }, 0] }] }),
    // Whose pack and whose receipt: the payer's address.
    text("holder_email", 254, "Payer's e-mail", { ...opt, semantic: "email", rules: { copy: { via: "payer_id", from: "email", mode: "always" } } }),
    bool("proved", "Signed in, or made at the desk", false, { nullable: true }),
    // What a pack gives back: a cancel in time, a class the studio cancelled, a hold let go, or a late place filled again. An
    // excuse takes the mark and the fee away and nothing more: the class stays used.
    flag("gives_back", "Gives the class back", {
      or: [
        eq("state", "cancelled"),
        eq("state", "class_cancelled"),
        eq("state", "lapsed"),
        { and: [eq("state", "late_cancelled"), eq("refilled", true)] },
      ],
    }),
    // What the pack is told: a class the studio called off gives it more time as well as the class.
    flag("called_off", "Called off by the studio", eq("state", "class_cancelled")),
    money("paid_by_hand", "Paid at the desk", { default: 0, rules: { rollup: { from: "payments", via: "booking_id", sum: "by_hand" } } }),
    // Taken by hand, so given back by hand: the desk's list, until somebody there says it was.
    at("given_back_at", "Given back", opt),
    text("given_back_by", 120, "Given back by", { ...opt, rules: { stamp: { set: "user-name", on: { column: "given_back_at", filled: true } } } }),
    money("to_give_back", "To give back", { default: 0, rules: { formula: { if: [{ and: [eq("gives_back", 1), { isNull: "given_back_at" }] }, zero("paid_by_hand"), 0] } } }),
    // A mark and a fee are for a membership's booking, neither excused nor filled again.
    flag("marks", "Leaves a mark", {
      and: [eq("way", "membership"), { or: [eq("state", "late_cancelled"), eq("state", "no_show")] }, eq("refilled", false), eq("excused", false)],
    }),
    // The flat fee as they were told it when they booked, and as the class has it now. What is charged is the lower: a studio
    // that raises it raises it for bookings to come, and one that lowers it, or stops charging it, does so for everybody.
    int("class_fee", "Flat fee when booked: applies", { ...opt, rules: copied("session_id", "fee_applies") }),
    money("class_fee_amount", "Flat fee when booked", { ...opt, rules: copied("session_id", "fee_amount") }),
    int("fee_now", "Flat fee now: applies", { ...opt, rules: followed("session_id", "fee_applies") }),
    money("fee_now_amount", "Flat fee now", { ...opt, rules: followed("session_id", "fee_amount") }),
    money("late_fee", "Flat fee for a late cancel", {
      ...opt,
      rules: { formula: { if: [{ and: [eq("way", "membership"), eq("class_fee", 1), { gt: [{ coalesce: ["fee_now", "class_fee"] }, 0] }] }, { min: ["class_fee_amount", { coalesce: ["fee_now_amount", "class_fee_amount"] }] }, NOTHING] } },
    }),
    flag("charges_fee", "Charges the flat fee", {
      and: [eq("way", "membership"), { or: [eq("state", "late_cancelled"), eq("state", "no_show")] }, eq("refilled", false), eq("excused", false), { gt: [zero("late_fee"), 0] }],
    }),
    flag("still_booked", "Booked, and not begun", eq("state", "booked")),
    // Reminded only when booked before the reminder would go: whoever books this evening's class has just been told all of it.
    int("reminder_kind", "Reminder of this kind of class (hours)", { ...opt, rules: copied("class_type_id", "reminder_hours") }),
    int("reminder_studio", "Reminder of the studio (hours)", { ...opt, rules: { default: { from: setting("reminder_hours") } } }),
    flag("reminds", "Is reminded", { gt: [{ hoursBetween: ["booked_at", "starts_at"] }, { coalesce: ["reminder_kind", { coalesce: ["reminder_studio", 24] }] }] }),
    // ── what its e-mails say: filled only where the line is true, since a line with an empty value is left out ──
    int("mail_mark", "E-mail: counts as a mark", { ...opt, rules: { formula: { if: [eq("marks", 1), 1, NOTHING] } } }),
    money("mail_fee", "E-mail: flat fee that may follow", { ...opt, rules: { formula: { if: [eq("charges_fee", 1), "late_fee", NOTHING] } } }),
    int("mail_kept", "E-mail: class or price kept", { ...opt, rules: { formula: { if: [{ and: [{ or: [eq("way", "pack"), eq("way", "single")] }, { or: [eq("state", "late_cancelled"), eq("state", "no_show")] }, eq("refilled", false)] }, 1, NOTHING] } } }),
    int("mail_member", "E-mail: booked with a membership", { ...opt, rules: { formula: { if: [eq("way", "membership"), 1, NOTHING] } } }),
  ],
  {
    keyField: "ref",
    unique: [["session_id", "person_id", "stands"], ["session_id", "spot_taken"]],
    book: BOOK,
    // A place of the class, counted while it is taken; one being paid for counts until its timed move lets it go.
    capacity: {
      kind: "parent",
      via: "session_id",
      size: { column: "places" },
      countWhere: { column: "state", values: TAKES_A_PLACE },
      lockBy: "session_id",
    },
    // What a pack or a code takes off, inside the save.
    adjust: {
      by: { addOn: "offers" },
      needs: PACKS,
      lines: [
        {
          self: true,
          price: "price",
          discount: "line_discount",
          what: [
            { column: "class_type_id", as: "item" },
            { column: "group_id", as: "category" },
            { column: "wide_group_id", as: "type" },
            // Where: a pack may be good at some locations only.
            { column: "location_id", as: "tag" },
          ],
        },
      ],
      order: { discount: "discount", customer: { link: "payer_id", address: "email", proved: "proved" } },
      codes: { table: "booking_codes", via: "booking_id", typed: "typed", code: "code_id", voucher: "voucher_id", removed: "removed_at" },
      uses: "uses",
      frozen: { to: ["attended", "no_show", "cancelled", "late_cancelled", "class_cancelled", "lapsed"] },
    },
    postings: [
      {
        id: "uses",
        into: { addOn: "offers", ledger: "value", action: "redeem" },
        needs: PACKS,
        post: { on: { create: true } },
        reverse: { on: { column: "gives_back", in: [1] }, map: { called_off: "called_off" } },
        map: {},
      },
    ],
  },
);

/** A pack or a code on a booking. */
export const BOOKING_CODES: Table = table(
  "booking_codes",
  "Pack or code on a booking",
  "Packs and codes on bookings",
  [
    id,
    fk("booking_id", "bookings", "Booking"),
    fk("location_id", "locations", "Location", true, { rules: copied("booking_id", "location_id") }),
    text("typed", 40, "Typed"),
    addOnLink("code_id", "offers", "codes", "Code"),
    addOnLink("voucher_id", "offers", "vouchers", "Pack"),
    at("removed_at", "Removed", opt),
  ],
);

/** Who waits for a full class. Adminium writes all of it as the list moves on, but for the priority, which is the studio's. */
export const WAITING_LIST: Table = table(
  "waiting_list",
  "Place on a waiting list",
  "Waiting lists",
  [
    id,
    fk("session_id", "sessions", "Class"),
    fk("person_id", "people", "Person"),
    fk("booked_by_id", "people", "Joined by", true),
    fk("location_id", "locations", "Location", true, { rules: { copy: { via: "session_id", from: "location_id", mode: "always", follow: true } } }),
    // Higher first, then the longest waiting.
    int("priority", "Priority", { default: 0 }),
    at("joined_at", "Joined", opt),
    choice("state", "Status", { waiting: "Waiting", offered: "A place to claim", booked: "Booked", left: "Left", closed: "Closed" }, {
      default: "waiting",
      tones: { waiting: "info", offered: "accent", booked: "pos", left: "neutral", closed: "neutral" },
    }),
    at("offered_at", "Offered", opt),
    at("offer_until", "Claim until", opt),
    fk("spot_id", "spots", "Spot", true),
    // Two offers let go in thirty days move a person to the back for two weeks.
    at("lapsed_at", "Offer let go", opt),
    at("passed_at", "Passed over", opt),
    text("why", 40, "Why passed over", opt),
    fk("booking_id", "bookings", "Became", true),
  ],
  { unique: [["session_id", "person_id"]] },
);

/** A late cancel or a missed class of a member: so many in so many days pause booking. */
export const STRIKES: Table = table(
  "strikes",
  "Mark",
  "Marks",
  [
    id,
    createdAt,
    fk("booking_id", "bookings", "Booking", false, { unique: true }),
    fk("person_id", "people", "Person"),
    fk("location_id", "locations", "Location", true, { rules: copied("booking_id", "location_id") }),
    choice("kind", "For", { late_cancelled: "Cancelled late", no_show: "Missed" }),
    // Kept in step with the booking: a place filled again, or an excuse, takes the mark's weight away.
    int("stands", "Stands on the booking", { ...opt, rules: { copy: { via: "booking_id", from: "marks", mode: "always", follow: true } } }),
    at("waived_at", "Lifted", opt),
    text("waived_by", 120, "Lifted by", { ...opt, rules: { stamp: { set: "user-name", on: { column: "waived_at", filled: true } } } }),
    flag("counts", "Counts", { and: [{ eq: ["stands", 1] }, { isNull: "waived_at" }] }),
  ],
);

/**
 * The flat fee of a late cancel or a missed class. It waits for a day in which the studio can waive it, and longer while a
 * reason somebody gave is not answered; then its pay link goes out. The amount is never charged to a card by itself. A
 * booking that stops charging (excused, filled again, called off) takes its fee with it.
 */
export const FEES: Table = table(
  "fees",
  "Flat fee",
  "Flat fees",
  [
    id,
    createdAt,
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "FE-", length: 6 } } }),
    fk("booking_id", "bookings", "Booking", false, { unique: true }),
    // Who pays: the member, or a child's guardian.
    fk("payer_id", "people", "Who pays"),
    fk("location_id", "locations", "Location", true, { rules: copied("booking_id", "location_id") }),
    text("payer_email", 254, "Payer's e-mail", { ...opt, semantic: "email", rules: { copy: { via: "payer_id", from: "email", mode: "always" } } }),
    // Said on the pay page: the class and its day, and never why.
    text("title", 80, "Class", { ...opt, rules: { personal: false, ...copied("booking_id", "title") } }),
    at("class_at", "Class on", { ...opt, rules: copied("booking_id", "starts_at") }),
    int("still_charged", "The booking still charges it", { ...opt, rules: followed("booking_id", "charges_fee") }),
    int("booked_again", "The late cancel was taken back", { ...opt, rules: followed("booking_id", "still_booked") }),
    int("reason_open", "Reason still to answer", { ...opt, rules: followed("booking_id", "reason_open") }),
    // What the booking's late cancel costs now: somebody who took one back and cancels late again owes what they were told then.
    money("amount", "Amount", { ...opt, rules: followed("booking_id", "late_fee") }),
    money("paid", "Paid", { default: 0, rules: { rollup: { from: "payments", via: "fee_id", sum: "amount", where: { column: "voided", eq: false } } } }),
    money("due", "Still to pay", { default: 0, rules: { formula: { max: [0, { sub: [zero("amount"), zero("paid")] }] } } }),
    at("waive_until", "Can be waived until", { ...opt, rules: { stamp: { set: { moment: { column: "class_at", plus: { hours: setting("fee_waive_hours") } } }, on: "create" } } }),
    text("words_version", 20, "Version of the words", opt),
    choice("state", "Status", { waiting: "Can be waived", unpaid: "To pay", paid: "Paid", waived: "Waived", refunded: "Given back" }, {
      default: "waiting",
      tones: { waiting: "info", unpaid: "warn", paid: "pos", waived: "neutral", refunded: "neutral" },
    }),
    at("asked_at", "Asked for", { ...opt, rules: stampNow("state", ["unpaid"]) }),
    at("paid_at", "Paid on", { ...opt, rules: stampNow("state", ["paid"]) }),
    // Waived because its booking stopped charging it, by the rule and nobody's decision: it is asked for again if the booking
    // charges again. One that staff waived stays waived.
    int("let_go", "Waived by itself", { default: 0 }),
    at("waived_at", "Waived on", { ...opt, rules: stampNow("state", ["waived"]) }),
    text("waived_by", 120, "Waived by", { ...opt, rules: { stamp: { set: "user-name", on: { column: "state", values: ["waived"] } } } }),
    date("due_on", "Pay by", opt),
  ],
  { keyField: "ref" },
);

export const BOOKING_TABLES: Table[] = [BOOKINGS, BOOKING_CODES, WAITING_LIST, STRIKES, FEES];
