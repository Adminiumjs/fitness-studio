/**
 * What is sold besides memberships and single classes, how everything is paid, what is given back, and the e-mails.
 *
 *   - The studio is always the seller and takes the money on its own accounts.
 *   - An order sells packs and gift cards. It keeps where it was sold and how: made in the studio, it carries no right of
 *     withdrawal; a link sent from the desk to somebody at home does.
 *   - A payment made outside Adminium is a bank transfer, a card terminal, or the studio's own till with the number of its
 *     receipt. There is no cash here.
 */
import { withdrawalsTable } from "@adminiumjs/legal-kit/manifest";

import { at, bool, choice, clientKey, copied, createdAt, date, decimal, fk, flag, id, int, longText, money, opt, setting, stampNow, stampWho, table, text, KEPT_FOR_CONTRACT, KEPT_FOR_TAX, type Table } from "../columns.ts";
import { GIFT_CARDS, PACKS } from "../add-ons.ts";
import { MAIL_KINDS, TEXT_KINDS } from "../mail-kinds.ts";

const zero = (column: string) => ({ coalesce: [column, 0] });
const eq = (column: string, value: string | number | boolean) => ({ eq: [column, value] });

export const PACK_PRODUCTS: Table = table(
  "pack_products",
  "Pack on sale",
  "Packs on sale",
  [
    id,
    createdAt,
    text("name", 80, "Name", { rules: { personal: false } }),
    text("description", 300, "What it gives", { ...opt, rules: { personal: false } }),
    money("price", "Price", { rules: { validation: { min: 1 } } }),
    int("classes", "Classes", { default: 5, rules: { validation: { min: 1, max: 50 } } }),
    int("valid_days", "Lasts (days)", { default: 365, rules: { validation: { min: 1, max: 1830 } } }),
    // What it covers: one kind of class, a group, or a wider group. The one named must be filled.
    choice("covers", "Covers", { item: "One kind of class", category: "A group", type: "A wider group" }, { default: "type" }),
    fk("class_type_id", "class_types", "Kind of class", true, { rules: { requiredWhen: { column: "covers", in: ["item"] } } }),
    fk("group_id", "class_groups", "Group", true, { rules: { requiredWhen: { column: "covers", in: ["category", "type"] } } }),
    bool("everywhere", "At every location", true),
    // Where it is good, when not everywhere: the locations' numbers with commas. A sold pack keeps the ones it was sold with.
    text("only_at", 500, "Good at (locations)", { ...opt, rules: { personal: false, requiredWhen: { column: "everywhere", in: [false] } } }),
    // Once a person, before anything else they book or buy.
    bool("intro", "Intro offer", false),
    int("position", "Position", { default: 0 }),
    bool("active", "On sale", true),
  ],
  { keyField: "name" },
);

export const ORDER_STATES = { open: "To pay", paid: "Paid", lapsed: "Let go", withdrawn: "Withdrawn", refunded: "Refunded", returned: "Payment came back" };

export const ORDERS: Table = table(
  "orders",
  "Order",
  "Orders",
  [
    id,
    createdAt,
    clientKey,
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "OR-", length: 6 } } }),
    // Whose it is: the buyer's own, or the child's a guardian bought it for on the page. Adminium keeps the two apart there:
    // the child is the one named, and the guardian is stamped only through a link to them that is active now.
    fk("bought_by_id", "people", "Bought as a guardian by", true),
    fk("person_id", "people", "Bought by", false, { rules: { copy: { via: "bought_by_id", from: "id" } } }),
    fk("for_person_id", "people", "For", true, { rules: { copy: { via: "person_id", from: "id" } } }),
    // The pack a guardian asks for on the page, for a child: Adminium puts its line on the order (`issues.ts`).
    fk("child_pack_id", "pack_products", "Pack for a child", true, { rules: { linkable: { where: [{ column: "active", eq: true }] } } }),
    int("child_pack", "A child's pack to put on it", { ...opt, rules: { formula: { if: [{ isNull: "child_pack_id" }, 0, 1] } } }),
    text("buyer_name", 120, "Buyer", { ...opt, semantic: "name", rules: { copy: { via: "person_id", from: "name", mode: "always" } } }),
    text("buyer_email", 254, "Buyer's e-mail", { ...opt, semantic: "email", rules: { copy: { via: "person_id", from: "email", mode: "always" } } }),
    // What Offers writes to its holder about the pack goes in the buyer's own language.
    text("language", 16, "Language", { ...opt, rules: { copy: { via: "person_id", from: "language" } } }),
    bool("proved", "Signed in, or made at the desk", false),
    // The location the sale counts for: the buyer's own online, the desk's at the desk.
    fk("location_id", "locations", "Sold at", true, { rules: { copy: { via: "person_id", from: "home_location_id" } } }),
    choice("channel", "Sold", { online: "Online", link: "By a purchase link from the desk", desk: "At the desk" }, { default: "online" }),
    text("prepared_by", 120, "Prepared by", { ...opt, rules: stampWho }),
    choice("state", "Status", ORDER_STATES, { default: "open", tones: { open: "info", paid: "pos", lapsed: "neutral", withdrawn: "neutral", refunded: "neutral", returned: "danger" } }),
    money("total", "Total", { default: 0, rules: { rollup: { from: "order_lines", via: "order_id", sum: "amount" } } }),
    decimal("vat_rate", "VAT rate (%)", 2, { ...opt, rules: { personal: false, default: { from: setting("vat_rate") } } }),
    // Nothing, and not zero, for a studio that charges none: its receipt then names no tax.
    money("vat", "VAT in it", { ...opt, rules: { personal: false, formula: { if: [{ gt: [zero("vat_rate"), 0] }, { round: [{ div: [{ mul: [zero("total"), zero("vat_rate")] }, { add: [100, zero("vat_rate")] }] }, 2] }, { div: [1, 0] }] } } }),
    text("currency", 3, "Currency", { ...opt, rules: { default: { from: setting("currency") } } }),
    money("paid", "Paid", { default: 0, rules: { rollup: { from: "payments", via: "order_id", sum: "amount", where: { column: "voided", eq: false } } } }),
    money("due", "Still to pay", { default: 0, rules: { formula: { max: [0, { sub: [zero("total"), zero("paid")] }] } } }),
    // A page's order waits a day for its payment; one the desk prepared, as long as the desk says.
    at("pay_until", "Pay by", { ...opt, rules: { stamp: { set: { addMinutes: { hours: 24 } }, on: { column: "channel", values: ["online"] } } } }),
    at("paid_at", "Paid on", { ...opt, rules: stampNow("state", ["paid"]) }),
    // ── the contract ──
    text("legal_version", 40, "Legal texts", { ...opt, rules: { legalVersion: { acceptedAt: "terms_accepted_at" } } }),
    at("terms_accepted_at", "Terms accepted", opt),
    // Two boxes, neither ticked for anybody: use it at once, and know that a pack used up can't be given back.
    bool("early_use", "Asked to use it within the withdrawal period", false),
    // Not asked for at once: good from the day after the withdrawal period. That runs from the payment, which for a link sent
    // by the desk may come days after the order; the day of the payment is not counted.
    date("paid_on", "Paid on (day)", { ...opt, rules: { stamp: { set: "today", on: { column: "state", values: ["paid"] } } } }),
    date("usable_from", "Usable from", { ...opt, rules: { stamp: { set: { addDays: { date: "paid_on", days: 15 } }, on: { column: "state", values: ["paid"] }, strict: true } } }),
    flag("starts_at_once", "Usable at once", { or: [eq("early_use", true), eq("channel", "desk")] }),
    bool("knows_used_up", "Knows a used-up pack can't be given back", false),
    int("classes_sold", "Classes bought", { default: 0, rules: { rollup: { from: "order_lines", via: "order_id", sum: "classes" } } }),
    int("classes_used", "Classes used", { default: 0 }),
    // ── a withdrawal, worked out here: nothing to give back for a sale made in the studio or a pack used up; otherwise the
    // classes not used, or all of it when nobody asked to start early. ──
    flag("no_right", "No right of withdrawal", {
      or: [eq("channel", "desk"), { and: [{ gt: ["classes_sold", 0] }, { gte: ["classes_used", "classes_sold"] }, eq("knows_used_up", true)] }],
    }),
    money("kept", "Kept on withdrawal", {
      default: 0,
      rules: {
        formula: {
          coalesce: [
            { if: [{ and: [eq("early_use", true), { gt: ["classes_sold", 0] }] }, { round: [{ div: [{ mul: [zero("total"), { min: ["classes_used", "classes_sold"] }] }, { max: [1, "classes_sold"] }] }, 2] }, 0] },
            0,
          ],
        },
      },
    }),
    money("refund", "Given back on withdrawal", { default: 0, rules: { formula: { sub: [zero("total"), zero("kept")] } } }),
    // What its confirmation says of the contract: filled only where the line is true.
    int("mail_distance", "E-mail: bought online", { ...opt, rules: { formula: { if: [eq("channel", "desk"), { div: [1, 0] }, 1] } } }),
    int("mail_early", "E-mail: asked to use it early", { ...opt, rules: { formula: { if: [eq("early_use", true), 1, { div: [1, 0] }] } } }),
  ],
  { keyField: "ref", keep: KEPT_FOR_TAX },
);

/** A pack's rule in Offers, by what the pack covers: Offers wants one link to it. */
const packSale = (id: string, covers: string[], target: string) => ({
  id,
  into: { addOn: "offers", ledger: "value", action: "sell-pack" },
  needs: PACKS,
  via: "order_id",
  only: { column: "covers", in: covers },
  reserve: { on: { create: true } },
  post: { on: { to: ["paid"] } },
  reverse: { on: { to: ["lapsed"], from: ["open"] } },
  map: {
    amount: "amount",
    name: "name",
    uses: "classes",
    what: "covers",
    target,
    holder_email: { parent: "buyer_email" },
    holder_name: { parent: "buyer_name" },
    language: { parent: "language" },
    proved: { parent: "proved" },
    valid_days: "valid_days",
    usable_from: { parent: "usable_from" },
    at_once: { parent: "starts_at_once" },
    everywhere: "everywhere",
    only_at: "only_at",
  },
});

export const ORDER_LINES: Table = table(
  "order_lines",
  "Order line",
  "Order lines",
  [
    id,
    fk("order_id", "orders", "Order"),
    choice("kind", "Kind", { pack: "Pack", gift_card: "Gift card" }, { default: "pack" }),
    fk("pack_product_id", "pack_products", "Pack", true, { rules: { linkable: { where: [{ column: "active", eq: true }] }, requiredWhen: { column: "kind", in: ["pack"] } } }),
    // Whose bookings spend the pack: the buyer's own, or the child's it was bought for. Always filled for a pack.
    fk("for_person_id", "people", "Only for", true, { rules: { requiredWhen: { column: "kind", in: ["pack"] }, copy: { via: "order_id", from: "for_person_id" } } }),
    // What was sold, as it was: a page names the pack and never a figure.
    text("name", 80, "Name", { ...opt, rules: { personal: false, ...copied("pack_product_id", "name") } }),
    money("pack_price", "Price", { ...opt, rules: copied("pack_product_id", "price") }),
    int("classes", "Classes", { ...opt, rules: copied("pack_product_id", "classes") }),
    int("valid_days", "Lasts (days)", { ...opt, rules: copied("pack_product_id", "valid_days") }),
    choice("covers", "Covers", { item: "One kind of class", category: "A group", type: "A wider group" }, { ...opt, rules: copied("pack_product_id", "covers") }),
    fk("class_type_id", "class_types", "Kind of class", true, { rules: copied("pack_product_id", "class_type_id") }),
    fk("group_id", "class_groups", "Group", true, { rules: copied("pack_product_id", "group_id") }),
    bool("everywhere", "At every location", true, { nullable: true, rules: copied("pack_product_id", "everywhere") }),
    text("only_at", 500, "Good at (locations)", { ...opt, rules: { personal: false, ...copied("pack_product_id", "only_at") } }),
    bool("intro", "Intro offer", false, { nullable: true, rules: copied("pack_product_id", "intro") }),
    text("intro_reason", 120, "Why an intro offer was sold again", opt),
    money("gift_amount", "Loaded", { ...opt, rules: { validation: { min: 1 }, requiredWhen: { column: "kind", in: ["gift_card"] } } }),
    text("to_name", 120, "To", { ...opt, semantic: "name" }),
    text("to_email", 254, "To (e-mail)", { ...opt, semantic: "email", rules: { validation: { format: "email" } } }),
    // As much as Offers takes for the card.
    text("message", 200, "Message", { ...opt, rules: { personal: true, validation: { maxLength: 200 } } }),
    money("amount", "Amount", { default: 0, rules: { formula: { coalesce: ["pack_price", zero("gift_amount")] } } }),
  ],
  {
    keep: KEPT_FOR_TAX,
    // One of each pack an order: a line sent twice is one line.
    unique: [["order_id", "pack_product_id"]],
    postings: [
      packSale("pack-of-one", ["item"], "class_type_id"),
      packSale("pack-of-a-group", ["category", "type"], "group_id"),
      {
        // Withdrawn, refunded or a payment that came back: what is left of the pack goes, what was used stands.
        id: "pack-back",
        into: { addOn: "offers", ledger: "value", action: "recall-pack" },
        needs: PACKS,
        via: "order_id",
        only: { column: "kind", eq: "pack" },
        post: { on: { to: ["withdrawn", "refunded", "returned"], from: ["paid"] } },
        map: { sale: { row: true }, even_if_used: { value: true } },
      },
      {
        id: "gift-card",
        into: { addOn: "offers", ledger: "value", action: "issue" },
        needs: GIFT_CARDS,
        via: "order_id",
        only: { column: "kind", eq: "gift_card" },
        reserve: { on: { create: true } },
        post: { on: { to: ["paid"] } },
        reverse: { on: { to: ["lapsed"], from: ["open"] } },
        map: { amount: "gift_amount", to_name: "to_name", to_email: "to_email", message: "message" },
      },
    ],
  },
);

/** What a member owes after a payment came back for time or classes already had: paid by link, never charged by itself. */
export const OWED: Table = table(
  "owed",
  "Owed after a returned payment",
  "Owed after returned payments",
  [
    id,
    createdAt,
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "OW-", length: 6 } } }),
    fk("person_id", "people", "Who owes"),
    // What the payment that came back was for.
    fk("period_id", "membership_periods", "Membership payment", true),
    fk("order_id", "orders", "Order", true),
    fk("location_id", "locations", "Location", true),
    money("had", "For what was used", { rules: { validation: { min: 0 } } }),
    // The bank's own charge, as its statement says: typed, never a flat amount.
    money("bank_charge", "The bank's charge", { default: 0, rules: { validation: { min: 0 } } }),
    money("amount", "Amount", { default: 0, rules: { formula: { add: ["had", zero("bank_charge")] } } }),
    money("paid", "Paid", { default: 0, rules: { rollup: { from: "payments", via: "owed_id", sum: "amount", where: { column: "voided", eq: false } } } }),
    money("due", "Still to pay", { default: 0, rules: { formula: { max: [0, { sub: [zero("amount"), zero("paid")] }] } } }),
    text("payer_email", 254, "Payer's e-mail", { ...opt, semantic: "email", rules: { copy: { via: "person_id", from: "email", mode: "always" } } }),
    choice("state", "Status", { unpaid: "To pay", paid: "Paid", waived: "Waived" }, { default: "unpaid", tones: { unpaid: "danger", paid: "pos", waived: "neutral" } }),
    text("made_by", 120, "By", { ...opt, rules: stampWho }),
  ],
  { keyField: "ref", keep: KEPT_FOR_TAX },
);

export const PAYMENTS_TABLE: Table = table(
  "payments",
  "Payment",
  "Payments",
  [
    id,
    createdAt,
    clientKey,
    text("ref", 12, "Reference", { ...opt, unique: true, rules: { code: { prefix: "PA-", length: 6 } } }),
    // What it pays: one of these.
    fk("order_id", "orders", "Order", true),
    fk("booking_id", "bookings", "Booking", true),
    fk("period_id", "membership_periods", "Membership payment", true),
    fk("fee_id", "fees", "Flat fee", true),
    fk("pause_id", "pauses", "Pause", true),
    fk("owed_id", "owed", "Owed", true),
    // Where it counts: where the thing it pays was sold, read off that row. The key of the location: what is
    // worked out from several rows is a number to Adminium, and not a link.
    ...([["order", "Order's location"], ["booking", "Booking's location"], ["period", "Membership's location"], ["fee", "Flat fee's location"], ["pause", "Pause's location"], ["owed", "Owed location"]] as const).map(([of, label]) => int(`${of}_location`, label, { ...opt, rules: { personal: false, copy: { via: `${of}_id`, from: "location_id", mode: "always" } } })),
    int("counts_for", "Counts for", { ...opt, rules: { personal: false, formula: ["booking_location", "order_location", "period_location", "fee_location", "pause_location"].reduceRight<unknown>((then, of) => ({ coalesce: [of, then] }), "owed_location") } }),
    money("amount", "Amount"),
    text("currency", 3, "Currency", { ...opt, rules: { default: { from: setting("currency") } } }),
    decimal("vat_rate", "VAT rate (%)", 2, { ...opt, rules: { personal: false, default: { from: setting("vat_rate") } } }),
    money("vat", "VAT in it", { ...opt, rules: { personal: false, formula: { round: [{ div: [{ mul: ["amount", zero("vat_rate")] }, { add: [100, zero("vat_rate")] }] }, 2] } } }),
    choice("method", "Paid by", { online: "Online", bank: "Bank transfer", till: "The studio's own till", card: "Card terminal" }),
    // The number on the till's own receipt.
    text("till_receipt", 40, "Till receipt number", { ...opt, unique: true, rules: { personal: false, requiredWhen: { column: "method", in: ["till"] } } }),
    at("paid_at", "Paid"),
    money("fee", "Provider fee", opt),
    text("country", 2, "Payer's country (from the payment service)", opt),
    money("refunded", "Refunded", opt),
    text("payment_ref", 120, "Provider reference", { ...opt, unique: true }),
    text("provider", 40, "Provider", opt),
    text("recorded_by", 120, "Recorded by", { ...opt, rules: stampWho }),
    bool("voided", "Voided", false),
    // What the studio itself took, so what it gives back itself.
    money("by_hand", "Taken by hand", { default: 0, rules: { formula: { if: [{ or: [eq("voided", true), eq("method", "online")] }, 0, "amount"] } } }),
  ],
  { keyField: "ref", keep: KEPT_FOR_TAX },
);

/** A refund done or undone, a dispute opened, won or lost, dated when the money moved. Written by Adminium alone. */
export const MONEY_EVENTS: Table = table(
  "money_events",
  "Money event",
  "Money events",
  [
    id,
    createdAt,
    fk("payment_id", "payments", "Payment"),
    text("ref", 120, "Reference", { unique: true }),
    choice("kind", "Event", { refund: "Refund", refund_undone: "Refund undone", dispute_opened: "Dispute opened", dispute_won: "Dispute won", dispute_lost: "Dispute lost" }, {
      tones: { refund: "neutral", refund_undone: "info", dispute_opened: "danger", dispute_won: "pos", dispute_lost: "danger" },
    }),
    money("amount", "Amount"),
    at("at", "When the money moved"),
    text("currency", 3, "Currency", opt),
    choice("source", "By", { staff: "Staff", member: "The member", app: "The app", auto: "Automatic", provider: "The payment service", dispute: "A dispute" }, opt),
    int("counts_for", "Counts for", { ...opt, rules: { copy: { via: "payment_id", from: "counts_for" } } }),
    fk("period_id", "membership_periods", "Membership payment", true, { rules: { copy: { via: "payment_id", from: "period_id" } } }),
  ],
  { keep: KEPT_FOR_TAX },
);

/** An order given back within the withdrawal period, by its buyer online or taken in by the studio. */
export const WITHDRAWALS: Table = table(
  "withdrawals",
  "Withdrawal",
  "Withdrawals",
  [
    id,
    createdAt,
    fk("order_id", "orders", "Order", false, { unique: true }),
    { ...fk("person_id", "people", "Withdrawn by"), rules: { copy: { via: "order_id", from: "person_id" } } },
    at("received_at", "Received", { rules: { stamp: { set: "now", on: "create" } } }),
    // Fourteen days after it was received.
    at("refund_by", "Refund by", { rules: { stamp: { set: { addMinutes: { hours: 336 } }, on: "create" } } }),
    int("classes_used", "Classes used", { ...opt, rules: copied("order_id", "classes_used") }),
    int("classes_sold", "Classes bought", { ...opt, rules: copied("order_id", "classes_sold") }),
    money("kept", "Kept", { default: 0 }),
    money("refund", "To refund"),
    text("name", 200, "Name", { ...opt, semantic: "name" }),
    text("email", 254, "E-mail", { ...opt, semantic: "email" }),
    text("language", 16, "Language", opt),
    at("refunded_at", "Refunded", opt),
    choice("state", "Status", { received: "Received", refunded: "Refunded", refused: "No right of withdrawal" }, { default: "received", tones: { received: "warn", refunded: "pos", refused: "neutral" } }),
  ],
  { keep: KEPT_FOR_CONTRACT },
);

/** "Withdraw from a contract" with no sign-in: kept as typed, linked to its order by the studio (the legal kit's table). */
export const WITHDRAWAL_NOTICES = withdrawalsTable({
  ref: "withdrawal_notices",
  orders: "orders",
  labels: {
    orderRef: { "en-US": "Contract, as typed", "de-DE": "Vertrag, wie eingegeben", "fr-FR": "Contrat, tel que saisi", "da-DK": "Aftale, som skrevet", "cs-CZ": "Smlouva, jak byla napsána", "ar-EG": "العقد كما كُتب", "zh-CN": "合同（按填写原样）", "zh-TW": "合約（依填寫原樣）" },
    all: { "en-US": "The whole contract", "de-DE": "Der ganze Vertrag", "fr-FR": "Tout le contrat", "da-DK": "Hele aftalen", "cs-CZ": "Celá smlouva", "ar-EG": "العقد بالكامل", "zh-CN": "整份合同", "zh-TW": "整份合約" },
  },
}) as unknown as Table;

/** The studio's e-mails, each a row staff can read. What writes them comes with the messages. */
export const OUTBOX: Table = table(
  "outbox",
  "Message",
  "Messages",
  [
    id,
    choice("kind", "Kind", { ...MAIL_KINDS, ...TEXT_KINDS }),
    fk("person_id", "people", "To", true),
    fk("booking_id", "bookings", "Booking", true),
    fk("waiting_id", "waiting_list", "Waiting list", true),
    fk("session_id", "sessions", "Class", true),
    fk("order_id", "orders", "Order", true),
    fk("membership_id", "memberships", "Membership", true),
    fk("period_id", "membership_periods", "Membership payment", true),
    fk("fee_id", "fees", "Flat fee", true),
    fk("pause_id", "pauses", "Pause", true),
    fk("owed_id", "owed", "Owed", true),
    fk("withdrawal_id", "withdrawals", "Withdrawal", true),
    fk("notice_id", "withdrawal_notices", "Withdrawal sent by form", true),
    fk("link_id", "guardian_links", "Guardian link", true),
    fk("rules_id", "house_rules", "House rules", true),
    fk("request_id", "serious_requests", "Request to end for a serious reason", true),
    fk("instructor_id", "instructors", "Instructor", true),
    // Whom it is about, when nothing else says so: the person whose booking is paused, or whose first class it was.
    fk("about_id", "people", "About", true),
    text("to_address", 254, "Sent to", opt),
    text("language", 16, "Language", opt),
    choice("status", "Status", { queued: "Waiting to go", held: "Held", sent: "Sent", failed: "Couldn't send", skipped: "Not sent" }, {
      default: "queued",
      tones: { queued: "info", held: "warn", sent: "pos", failed: "danger", skipped: "neutral" },
    }),
    text("error", 300, "Why", opt),
    text("skip_reason", 40, "Why not sent", opt),
    text("subject_override", 300, "Subject sent", opt),
    longText("body_override", "Words sent"),
    at("due_at", "Due at", opt),
    at("sent_at", "Sent at", opt),
    text("repeat_key", 64, "Repeat key", opt),
    text("was", 1000, "Before the change", opt),
    text("text_reason", 40, "Why a text didn't go", opt),
    text("created_by", 120, "Queued by", { ...opt, rules: stampWho }),
    date("for_day", "For the day", opt),
    clientKey,
    createdAt,
  ],
);

export const MONEY_TABLES: Table[] = [PACK_PRODUCTS, ORDERS, ORDER_LINES, OWED, PAYMENTS_TABLE, MONEY_EVENTS, WITHDRAWALS, WITHDRAWAL_NOTICES, OUTBOX];
