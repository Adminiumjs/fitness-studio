/**
 * Selling memberships (Adminium's `memberships` word, mapped onto `tables/memberships.ts`), and everything a payment
 * service may take money for. All of it arrives switched off: whoever manages payments in Adminium switches it on.
 */
import { setting } from "./columns.ts";
import { MEMBER_STATUSES } from "./tables/memberships.ts";

/** Where a member comes back to after paying. */
export const MEMBERSHIP_RETURN = "/membership";
export const CLASSES_RETURN = "/classes";

const STATUS_VALUES = { pending: "pending", trialing: "trial", scheduled: "scheduled", active: "active", pastDue: "past_due", lapsed: "lapsed", paused: "paused", cancelling: "ending", ended: "ended" } as const;
for (const value of Object.values(STATUS_VALUES)) if (!(value in MEMBER_STATUSES)) throw new Error(`memberships.status has no "${value}"`);

const CURRENCY = { setting: setting("currency") };

export const MEMBERSHIPS = [
  {
    members: "memberships",
    plans: {
      table: "membership_plans",
      name: "name",
      amount: "price",
      currency: CURRENCY,
      period: "period",
      periodCount: "period_count",
      trialDays: "trial_days",
      active: "active",
      quantity: null,
      joiningFee: "joining_fee",
      maxPeriods: "max_periods",
      minimumPeriods: "minimum_periods",
      memberPause: { allowed: "pause_on", longest: "pause_max_periods", shortest: "pause_min_periods", aYear: "pauses_a_year", notice: "pause_notice_days", fee: "pause_fee", movesTerm: "pause_moves_term" },
    },
    member: {
      // A child's membership is the child's, and their guardian pays.
      customer: "person_id",
      payer: "payer_id",
      email: "email",
      plan: "plan_id",
      nextPlan: "next_plan_id",
      status: { column: "status", values: STATUS_VALUES },
      paidThrough: "paid_through",
      renewsAt: "renews_at",
      // Without the wish to start at once: on the day after the withdrawal period, and first charged then.
      startsAt: "starts_at",
      trialEndsAt: "trial_ends_at",
      pausesAt: "pauses_at",
      priceMovesAt: "price_moves_at",
      way: "way",
      legal: { version: "legal_version", acceptedAt: "terms_accepted_at", earlyStart: "early_start" },
    },
    periods: {
      table: "membership_periods",
      membership: "membership_id",
      plan: "plan_id",
      kind: "kind",
      trials: true,
      start: "starts_on",
      end: "ends_on",
      amount: "amount",
      due: "due",
      state: { column: "state", due: "due", paid: "paid", refunded: "refunded", disputed: "disputed", void: "void" },
    },
    pauses: {
      table: "pauses",
      membership: "membership_id",
      from: "from_on",
      until: "until_on",
      fee: "fee",
      state: { column: "state", unpaid: "unpaid", booked: "booked", running: "running", over: "over", dropped: "dropped" },
    },
    requests: { table: "serious_requests", ref: "ref", membership: "membership_id", state: { column: "state", open: "open", decided: "decided" }, counted: ["manager", "desk"] },
    returnTo: MEMBERSHIP_RETURN,
  },
];

/** The app's one table of payments, by the link that says what is paid. */
const paidThrough = (link: string) => ({
  kind: "table",
  table: "payments",
  link,
  amount: "amount",
  paidAt: "paid_at",
  // A card at the desk is written as `card`, its own word. It is not named here: a payment service calls a card paid online
  // the same, and that one is "online".
  method: { column: "method", values: { "*": "online", "bank-transfer": "bank", "till-receipt": "till" } },
  receipt: "till_receipt",
  reference: "payment_ref",
  refunded: "refunded",
  provider: "provider",
  currency: "currency",
  voided: "voided",
  country: "country",
  fee: "fee",
  events: { table: "money_events", payment: "payment_id", ref: "ref", kind: "kind", amount: "amount", at: "at", currency: "currency", source: "source" },
});

/** Never cash: a till's work is a till's, and its receipt number is what is written down here. */
const HAND_WAYS = ["bank-transfer", "till-receipt", "card"];
const GIVEN_BACK = [
  { from: ["booked"], to: "cancelled", by: ["customer", "staff", "system"] },
  { from: ["booked", "attended", "no_show", "late_cancelled"], to: "class_cancelled", by: ["staff", "system"] },
];

export const PAYMENTS = {
  handWays: HAND_WAYS,
  payables: [
    {
      table: "membership_periods",
      label: "ref",
      amount: { column: "amount" },
      currency: CURRENCY,
      due: { column: "due" },
      payments: paidThrough("period_id"),
      status: { column: "state", paid: "paid", refunded: "refunded", from: ["due"] },
      customerEmail: "holder_email",
      payableWhen: [{ column: "state", eq: "due" }],
      returnTo: MEMBERSHIP_RETURN,
      receipt: "engine",
    },
    // A single class: only ways that settle at once, since the place is held for minutes.
    {
      table: "bookings",
      label: "ref",
      amount: { column: "total" },
      currency: CURRENCY,
      due: { column: "due" },
      payments: paidThrough("booking_id"),
      status: { column: "state", paid: "booked", from: ["held"] },
      // Paid online and given back online, by the move itself.
      refundOn: { moves: GIVEN_BACK },
      customerEmail: "holder_email",
      payableWhen: [{ column: "pay_open", eq: 1 }],
      returnTo: CLASSES_RETURN,
      receipt: "engine",
      instantOnly: true,
    },
    // Packs and gift cards. The buyer may give one back within 14 days of paying, where the right stands.
    {
      table: "orders",
      label: "ref",
      amount: { column: "total" },
      currency: { column: "currency" },
      due: { column: "due" },
      payments: paidThrough("order_id"),
      status: { column: "state", paid: "paid", refunded: "refunded", from: ["open"] },
      withdraw: {
        table: "withdrawals",
        link: "order_id",
        within: { days: 14, from: "paid_at" },
        refund: "refund",
        kept: "kept",
        noRight: { column: "no_right", filled: true },
        state: { column: "state", to: "withdrawn" },
      },
      customerEmail: "buyer_email",
      payableWhen: [{ column: "state", eq: "open" }],
      returnTo: MEMBERSHIP_RETURN,
      // The purchase e-mail carries the contract and says what was paid: it is the receipt, and no second one is sent.
      receipt: "app",
    },
    // The flat fee, by its link and never by itself.
    {
      table: "fees",
      label: "ref",
      amount: { column: "amount" },
      currency: CURRENCY,
      due: { column: "due" },
      payments: paidThrough("fee_id"),
      status: { column: "state", paid: "paid", refunded: "refunded", from: ["unpaid"] },
      customerEmail: "payer_email",
      payableWhen: [{ column: "state", eq: "unpaid" }, { column: "still_charged", eq: 1 }],
      returnTo: MEMBERSHIP_RETURN,
      receipt: "engine",
      instantOnly: true,
    },
    {
      table: "pauses",
      label: "ref",
      amount: { column: "fee" },
      currency: CURRENCY,
      due: { column: "due" },
      payments: paidThrough("pause_id"),
      status: { column: "state", paid: "booked", from: ["unpaid"] },
      customerEmail: "payer_email",
      payableWhen: [{ column: "state", eq: "unpaid" }],
      returnTo: MEMBERSHIP_RETURN,
      receipt: "engine",
      instantOnly: true,
    },
    {
      table: "owed",
      label: "ref",
      amount: { column: "amount" },
      currency: CURRENCY,
      due: { column: "due" },
      payments: paidThrough("owed_id"),
      status: { column: "state", paid: "paid", from: ["unpaid"] },
      customerEmail: "payer_email",
      payableWhen: [{ column: "state", eq: "unpaid" }],
      returnTo: MEMBERSHIP_RETURN,
      receipt: "engine",
      instantOnly: true,
    },
  ],
};
