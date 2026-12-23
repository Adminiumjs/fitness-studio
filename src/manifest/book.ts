/**
 * How a place is booked: which column of a booking is what, and what may pay for it. One rule for the member's own page,
 * the front desk and Adminium itself; nothing else writes a booking.
 *
 *   membership   its member is the person, it is current on the class's day, and its plan covers the kind of class and the
 *                location, within its classes a week or a month;
 *   pack         held by whoever pays, bought for this person, good on that day and at that location (Offers says);
 *   single       a price of its own, for somebody of age, held for minutes until it is paid;
 *   free         a class said to be free.
 */
import { setting } from "./columns.ts";

const oneOf = (column: string, ...values: (string | number | boolean)[]) => ({ column, in: values });

export const BOOK = {
  session: {
    column: "session_id",
    starts: "starts_at",
    ends: "ends_at",
    where: [oneOf("state", "planned")],
    // A private is booked by the desk, and so is a children's class that doesn't say its ages.
    public: [oneOf("open_online", 1)],
    closed: oneOf("state", "cancelled"),
    opens: "opens_at",
    membersOpen: "members_open_at",
    online: "online_places",
    cancelUntil: "cancel_until",
    ages: { from: "age_from", to: "age_to" },
    fee: { on: "fee_applies", amount: "fee_amount" },
  },
  person: { column: "person_id", where: [oneOf("state", "active", "invited")], born: "born_on", name: "name" },
  by: "booked_by_id",
  payer: "payer_id",
  stands: "stands",
  returned: oneOf("gives_back", 1),
  key: "client_key",
  fills: "fills",
  refilled: "refilled",
  freeUntil: "promoted_free_until",
  excused: { column: "excused", asked: "excused_asked_at" },
  state: { column: "state", held: "held", booked: "booked", came: "attended", cancelled: "cancelled", late: "late_cancelled", closed: "class_cancelled", lapsed: "lapsed" },
  way: { column: "way", values: { membership: "membership", pack: "pack", single: "single", free: "free" } },
  channel: { column: "channel", online: "online", desk: "desk", list: "list" },
  membership: {
    column: "membership_id",
    plan: { table: "membership_plans", name: "name", perWeek: "per_week", perMonth: "per_month", aheadDays: "open_days" },
    covers: [
      // "Every class" is every ordinary one: a children's class or a private is covered by a plan that names it.
      { everything: { ...oneOf("covers", "all"), session: [oneOf("kind", "class")] }, table: "plan_class_types", plan: "plan_id", column: "class_type_id", session: "class_type_id" },
      { everything: oneOf("everywhere", true), table: "plan_locations", plan: "plan_id", column: "location_id", session: "location_id" },
    ],
  },
  pack: {
    sold: {
      table: "order_lines",
      for: "for_person_id",
      order: { column: "order_id", table: "orders", buyer: "person_id", gone: oneOf("state", "withdrawn", "refunded", "returned"), used: "classes_used" },
    },
  },
  single: { where: [{ column: "drop_in_price", empty: false }, oneOf("drop_in_desk_only", false)], price: "drop_in_price", total: "total", toGiveBack: "to_give_back" },
  free: { where: [oneOf("free", true)] },
  spot: {
    column: "spot_id",
    table: "spots",
    room: "room_id",
    number: "number",
    where: [oneOf("active", true)],
    session: "room_id",
    asked: { table: "rooms", column: "pick_spot" },
    out: { table: "spot_blocks", spot: "spot_id", from: "from_on", until: "until_on" },
    // How many spots there are to stand on that day: a page counts its free places by it.
    usable: "usable",
  },
  signed: { table: "rule_signatures", person: "person_id", of: "rules_id", where: [oneOf("state", "current")] },
  owes: { table: "fees", person: "payer_id", where: [oneOf("state", "unpaid")] },
  marks: {
    table: "strikes",
    person: "person_id",
    booking: "booking_id",
    at: "created_at",
    where: [oneOf("counts", 1)],
    most: setting("strikes_count"),
    days: setting("strikes_days"),
    block: setting("strikes_block_days"),
    until: "blocked_until",
  },
  desk: { reason: "override_reason", may: ["block", "owes", "age", "free"] },
  // A full class: the first in line whose membership or pack pays is booked as a place frees; somebody with neither gets the
  // place to buy for some minutes. At night nobody is offered one, and nobody is booked who could not say no in the morning.
  list: {
    table: "waiting_list",
    session: "session_id",
    person: "person_id",
    by: "booked_by_id",
    booking: "booking_id",
    spot: "spot_id",
    priority: "priority",
    joined: "joined_at",
    state: { column: "state", waiting: "waiting", offered: "offered", booked: "booked", left: "left", closed: "closed" },
    offered: "offered_at",
    until: "offer_until",
    lapsed: "lapsed_at",
    passed: { at: "passed_at", why: "why" },
    on: "list_on",
    cutoff: "list_cutoff_at",
    minutes: setting("claim_minutes"),
    most: 5,
    lapse: { most: 2, days: 30, back: 14 },
    quiet: { from: setting("quiet_from"), to: setting("quiet_to") },
    promoted: { column: "promoted", minutes: setting("promoted_free_minutes") },
  },
  // An intro offer is sold once, to somebody who never came, bought or joined here. Staff sell it again with a reason.
  newcomer: {
    table: "order_lines",
    for: "for_person_id",
    order: { column: "order_id", table: "orders", buyer: "person_id" },
    when: oneOf("intro", true),
    column: "pack_product_id",
    counts: oneOf("state", "open", "paid", "refunded", "returned"),
    before: [
      { table: "bookings", person: "person_id", where: [oneOf("state", "booked", "attended", "no_show", "late_cancelled")] },
      { table: "memberships", person: "person_id", where: [oneOf("status", "trial", "scheduled", "active", "past_due", "lapsed", "paused", "ending", "ended")] },
    ],
    reason: "intro_reason",
  },
};
