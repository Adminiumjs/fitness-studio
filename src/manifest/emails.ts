/**
 * The studio's e-mail templates, one a kind (`mail-kinds.ts`), in every language the app ships.
 *
 * The layout is written once here; a language is only its words (`mail-words/<tag>.ts`), so none can lose a block another
 * has. The words name values by a mark (`{T}`), which each kind fills from the row it is about, so a translator never types
 * a variable. A line with nothing to say is left out by a variable that is empty, never sent empty.
 *
 * The contract parts are the legal kit's, printed as the version the sale was made under. The model withdrawal form and
 * the withdrawal information keep the law's own wording, which says "Sie" in German; everything the studio says itself
 * says "du". Product research, not legal advice.
 */
import { LEGAL_EMAIL_WORDS } from "@adminiumjs/legal-kit";
import { legalEmailParts, receiptTemplate, type EmailBlock } from "@adminiumjs/legal-kit/manifest";

import { PAGE_WORDS } from "./page-words.ts";
import { l, LOCALES, type Tag } from "./labels.ts";
import { MAIL_KINDS, templateKey, type MailKind } from "./mail-kinds.ts";
import { MAIL_WORDS } from "./mail-words/index.ts";

export interface Block { block: string; id: string; data: Record<string, unknown>; showWhen?: { var: string }; otherwise?: string }
export interface Letter { subject: string; preheader: string; blocks: Block[]; footer?: string }
type Marks = Record<string, string>;
/** The kinds written here; the receipt of a withdrawal sent by form is the legal kit's. */
type OwnKind = Exclude<MailKind, "withdrawal_notice">;

const moment = (name: string) => `{{${name}.date}}, {{${name}.time}}`;
const COMMON: Marks = {
  "{STUDIO}": "{{appName}}",
  "{FIRST}": "{{recipient.first_name}}",
  "{SC}": "{{practice.strikes_count}}",
  "{SD}": "{{practice.strikes_days}}",
  "{SB}": "{{practice.strikes_block_days}}",
  "{PM}": "{{practice.pass_minutes}}",
};
/** A class, as the row the mail is about reads it. */
const ofBooking: Marks = { "{T}": "{{booking.title}}", "{D}": "{{booking.starts_at.day_month}}", "{H}": "{{booking.starts_at.time}}", "{WHO}": "{{booking.person.name}}", "{A}": "{{booking.mail_fee.money}}" };
const ofClass: Marks = { "{T}": "{{session.title}}", "{D}": "{{session.starts_at.day_month}}", "{H}": "{{session.starts_at.time}}", "{NAME}": "{{session.instructor.name}}" };
const ofWaiting: Marks = { ...ofClass, "{WHO}": "{{waiting.person.name}}", "{UD}": "{{waiting.offer_until.day_month}}", "{UH}": "{{waiting.offer_until.time}}" };
const ofFee: Marks = { "{T}": "{{fee.title}}", "{D}": "{{fee.class_at.day_month}}", "{A}": "{{fee.due.money}}" };
const ofPlan: Marks = { "{P}": "{{membership.plan.name}}" };
const ofPause: Marks = { "{A}": "{{pause.due.money}}", "{FD}": "{{pause.from_on.day_month}}", "{UD}": "{{pause.until_on.day_month}}" };
const ofChild: Marks = { "{NAME}": "{{guardian_link.child.name}}" };

const MARKS: Record<OwnKind, Marks> = {
  booked: ofBooking,
  reminder: ofBooking,
  booking_cancelled: ofBooking,
  late_cancel: ofBooking,
  no_show: ofBooking,
  class_cancelled: ofBooking,
  class_moved: ofClass,
  substitute: ofClass,
  list_joined: ofWaiting,
  list_booked: ofBooking,
  list_offer: ofWaiting,
  list_skipped: ofWaiting,
  list_closed: ofWaiting,
  blocked: { "{WHO}": "{{about.name}}", "{UD}": "{{about.blocked_until.day_month}}" },
  fee: ofFee,
  fee_waived: ofFee,
  purchase_link: { "{A}": "{{order.total.money}}", "{UD}": "{{order.pay_until.day_month}}" },
  receipt: {},
  owed: { "{A}": "{{owed.due.money}}" },
  withdrawal: {},
  first_visit: {},
  member_welcome: ofPlan,
  member_failed: ofPlan,
  member_lapsed: ofPlan,
  member_ending: ofPlan,
  member_ended: ofPlan,
  pause_fee: ofPause,
  pause_booked: ofPause,
  pause_ending: ofPause,
  resumed: ofPause,
  // Named by the studio and the plan, and never by a reason.
  proof_link: { "{P}": "{{request.plan_name}}", "{UD}": "{{request.proof_until.day_month}}" },
  debit_failed: { "{P}": "{{period.plan_name}}", "{A}": "{{period.amount.money}}" },
  house_rules: {},
  child_added: ofChild,
  guardian_confirm: ofChild,
  link_asked: {},
  // As long as Adminium waits for the answer (`comesOfAge` in `public.ts`).
  of_age_asked: { "{OA}": "14" },
  came_of_age: ofChild,
  staff_substitute: ofClass,
  staff_cancelled: ofClass,
  staff_no_pay_rule: { "{NAME}": "{{instructor.name}}" },
};
export const OWN_KINDS = (Object.keys(MARKS) as OwnKind[]).filter((kind) => kind in MAIL_KINDS);

export const fillMarks = (text: string, marks: Marks): string => text.replace(/\{[A-Z]+\}/g, (mark) => marks[mark] ?? COMMON[mark] ?? mark);

const CLASS_KINDS = new Set<OwnKind>(["booked", "reminder", "booking_cancelled", "late_cancel", "no_show", "class_cancelled", "class_moved", "substitute", "list_joined", "list_booked", "list_offer", "list_skipped", "list_closed", "blocked"]);
const isStaff = (kind: OwnKind) => kind.startsWith("staff_");
const ADDRESS = "{{practice.address|}}";
/** Who writes, where they are, and why this address got it. */
const footer = (why: string) => `{{appName}} · ${ADDRESS} · {{practice.email|}}\n${fillMarks(why, {})}`;

const IDENTITY = { name: "{{appName}}", address: ADDRESS, email: "{{practice.email|}}" };
const page = (path: string) => `{{booking_url}}${path}`;

const when = (variable: string, block: Block, otherwise?: string): Block => ({ ...block, showWhen: { var: variable }, ...(otherwise === undefined ? {} : { otherwise }) });
const without = (variable: string, block: Block): Block => ({ ...block, data: { ...block.data, onlyWithout: variable } });

/** What a contract's confirmation carries: the terms, and for one made online the withdrawal information and the model form. */
function contract(tag: Tag, source: { terms: string; withdrawalInfo: string; distance: string; early: string; acceptedAt: string; earlyLabel: string; earlyWords: string; received: string }): Block[] {
  const parts = legalEmailParts({ terms: source.terms, withdrawalInfo: source.withdrawalInfo, euOn: "practice.eu_on" }, tag, { identity: IDENTITY }) as (EmailBlock & Block)[];
  const terms = parts.filter((b) => b.id.startsWith("terms"));
  const rest = parts.filter((b) => !b.id.startsWith("terms"));
  // Asked for before paying: the very sentence that was ticked, and when.
  const early: Block = { block: "email.text", id: "early", data: { paras: [`${source.earlyLabel}:`, PAGE_WORDS[tag][source.earlyWords]!] } };
  const earlyAt: Block = { block: "email.text", id: "early-at", data: { paras: [`${source.received}: ${moment(source.acceptedAt)}`], tone: "muted", onlyWith: source.acceptedAt } };
  // The kit's German heading says "Ihr"; the law fixes the text below it and not its title.
  const title = (b: Block): Block => (b.id === "withdraw-title" && tag === "de-DE" ? { ...b, data: { ...b.data, text: "Widerrufsrecht" } } : b);
  return [...terms, ...rest.map((b) => when(source.distance, title(b))), when(source.early, early), when(source.early, earlyAt)];
}
function blocks(kind: OwnKind, tag: Tag): Block[] {
  const w = MAIL_WORDS[tag];
  const n = w.label;
  const f = (text: string) => fillMarks(text, MARKS[kind]);
  const words = w.mail[kind] as { h: string; b?: string } & Record<string, string>;
  const heading: Block = { block: "email.heading", id: "heading", data: { text: f(words.h) } };
  const para = (id: string, ...paras: string[]): Block => ({ block: "email.text", id, data: { paras: paras.map(f) } });
  const note = (id: string, text: string): Block => ({ block: "email.text", id, data: { paras: [f(text)], tone: "muted" } });
  const body = () => para("body", words.b!);
  const lines = (id: string, ...rows: [string, string][]): Block => ({ block: "email.tax-breakdown", id, data: { lines: rows.map(([label, amount]) => ({ label, amount: f(amount) })) } });
  const button = (label: string, url: string): Block => ({ block: "email.button", id: "button", data: { label, url } });
  // No link: nothing can be paid online for this studio, or not yet.
  const pay = [when("pay_url", button(w.button.pay, "{{pay_url}}")), without("pay_url", para("pay-how", n.payHow))];

  /** The class: for whom, when, where, with whom. */
  const place = (row: string): [string, string][] => [[n.where, `{{${row}.location.name|–}}`], [n.address, `{{${row}.location.address|–}}`]];
  const bookingFacts = [
    lines("class", [n.who, "{WHO}"], [n.when, moment("booking.starts_at")], ...place("booking")),
    when("session.instructor.name", lines("teacher", [n.teacher, "{{session.instructor.name}}"])),
    when("booking.spot_number", lines("spot", [n.spot, "{{booking.spot_number}}"])),
  ];
  const freeUntil = [
    when("booking.promoted_free_until", lines("free-moved-up", [n.free, moment("booking.promoted_free_until")])),
    without("booking.promoted_free_until", when("booking.cancel_until", lines("free", [n.free, moment("booking.cancel_until")]))),
  ];
  const waitingFacts = lines("class", [n.who, "{WHO}"], [n.when, moment("session.starts_at")], ...place("session"));
  const classFacts = lines("class", [n.when, moment("session.starts_at")], ...place("session"), [n.teacher, "{NAME}"]);
  const mine = button(w.button.classes, page("classes"));
  const timetable = button(w.button.timetable, "{{booking_url}}");
  const membership = button(w.button.membership, page("membership"));
  const account = button(w.button.account, "{{manage_url}}");
  /** What a late cancel or a missed class leaves behind: each line only where it is true for this booking. */
  const c = w.mail.consequence;
  const consequence = [when("booking.mail_kept", para("kept", c.kept)), when("booking.mail_mark", para("mark", c.mark)), when("booking.mail_fee", para("fee", c.fee)), when("booking.mail_mark", note("tell", c.tell))];

  switch (kind) {
    case "booked":
      return [heading, ...bookingFacts, lines("way", [n.way, "{{booking.way.label}}"]), ...freeUntil, note("pass", words.b!), mine];
    case "reminder":
      return [heading, ...bookingFacts, when("session.class_type.bring", para("bring", "{{session.class_type.bring}}")), when("booking.location.directions", note("directions", "{{booking.location.directions}}")), ...freeUntil, mine];
    case "booking_cancelled":
      return [heading, ...bookingFacts.slice(0, 2), body(), timetable];
    case "late_cancel":
    case "no_show":
      return [heading, ...bookingFacts.slice(0, 2), body(), ...consequence, mine];
    case "class_cancelled": {
      const k = w.mail.class_cancelled;
      return [heading, ...bookingFacts.slice(0, 2), body(), when("session.change_note", para("why", "{{session.change_note}}")), when("booking.mail_member", para("back", k.member), k.other), timetable];
    }
    case "class_moved":
      return [heading, lines("moved", [n.before, moment("was.starts_at")], [n.now, moment("session.starts_at")], ...place("session")), body(), when("session.change_note", para("why", "{{session.change_note}}")), mine];
    case "substitute":
      return [heading, classFacts, body(), mine];
    case "list_joined":
      return [heading, waitingFacts, when("session.list_cutoff_at", lines("stops", [n.stops, moment("session.list_cutoff_at")])), body(), mine];
    case "list_booked":
      return [heading, body(), ...bookingFacts, lines("way", [n.way, "{{booking.way.label}}"]), ...freeUntil, mine];
    case "list_offer":
      return [heading, waitingFacts, body(), button(w.button.claim, page("claim/{{session.id}}"))];
    case "list_skipped":
      return [heading, waitingFacts, body(), timetable];
    case "list_closed":
      return [heading, waitingFacts, when("session.cancelled_at", para("body", w.mail.list_closed.off), f(words.b!)), timetable];
    case "blocked":
      return [heading, lines("who", [n.who, "{WHO}"], [n.until, moment("about.blocked_until")]), body(), mine];
    case "fee":
      return [heading, lines("fee", [n.cls, "{{fee.title}}"], [n.when, moment("fee.class_at")], [n.toPay, "{A}"]), body(), ...pay, para("less", w.mail.fee.less), note("own", w.mail.fee.own)];
    case "fee_waived":
      return [heading, lines("fee", [n.cls, "{{fee.title}}"], [n.when, moment("fee.class_at")]), body()];
    case "receipt":
      return [
        heading,
        body(),
        // A pack by its name; a gift card has none.
        { block: "email.rows", id: "lines", data: { from: { link: "order", table: "order_lines", via: "order_id", orderBy: "id", limit: 20 }, row: { title: `{{row.name|${n.gift}}}`, amount: "{{row.amount.money}}" } } },
        lines("total", [n.total, "{{order.total.money}}"]),
        when("order.vat", lines("vat", [`${n.vat} ({{order.vat_rate.percent}})`, "{{order.vat.money}}"])),
        // How it was paid and when, one row a payment.
        { block: "email.rows", id: "paid", data: { from: { link: "order", table: "payments", via: "order_id", orderBy: "id", unless: "voided", limit: 5 }, row: { title: `${n.paid}: {{row.method.label}}`, meta: "{{row.paid_at.date}}", amount: "{{row.amount.money}}" } } },
        lines("ref", [LEGAL_EMAIL_WORDS[tag].reference, "{{order.ref}}"]),
        button(w.button.membership, page("membership")),
        ...contract(tag, { terms: "order.legal.terms", withdrawalInfo: "order.legal.withdrawal_info", distance: "order.mail_distance", early: "order.mail_early", acceptedAt: "order.terms_accepted_at", earlyLabel: n.earlyUse, earlyWords: "early.askPack", received: n.received }),
      ];
    case "proof_link":
      return [heading, body(), button(w.button.document, page("proof/{{request.id}}")), note("only", words["only"]!)];
    case "debit_failed":
      return [heading, body(), membership];
    case "purchase_link":
      return [heading, body(), button(w.button.buy, page("join/l-{{order.id}}"))];
    case "owed":
      return [heading, lines("owed", [n.debit, "{{owed.had.money}}"], [n.bank, "{{owed.bank_charge.money}}"], [n.toPay, "{A}"]), body(), ...pay];
    case "withdrawal":
      return [
        heading,
        lines("withdrawal", [LEGAL_EMAIL_WORDS[tag].reference, "{{returned.order.ref}}"], [n.received, moment("returned.received_at")], [n.refund, "{{returned.refund.money}}"], [n.by, "{{returned.refund_by.date}}"]),
        when("returned.classes_sold", lines("used", [n.used, "{{returned.classes_used|0}} / {{returned.classes_sold}}"])),
        body(),
      ];
    case "first_visit":
      return [heading, body(), button(w.button.prices, page("prices"))];
    case "member_welcome":
      return [
        heading,
        body(),
        lines("plan", [n.price, "{{membership.plan.price.money}} · {{membership.plan.period.label}}"]),
        when("membership.plan.joining_fee", lines("joining", [n.joining, "{{membership.plan.joining_fee.money}}"])),
        when("membership.plan.minimum_total", lines("term", [n.term, "{{membership.plan.minimum_total.money}}"])),
        when("membership.paid_through", lines("paid", [n.paidTo, "{{membership.paid_through}}"])),
        membership,
        ...contract(tag, { terms: "legal.terms", withdrawalInfo: "legal.withdrawal_info", distance: "membership.mail_distance", early: "membership.mail_early", acceptedAt: "membership.terms_accepted_at", earlyLabel: n.earlyStart, earlyWords: "early.ask", received: n.received }),
      ];
    case "member_failed":
    case "member_lapsed":
      return [heading, body(), membership];
    case "member_ending":
      return [heading, when("membership.paid_through", lines("until", [n.until, "{{membership.paid_through}}"])), body(), membership];
    case "member_ended":
      return [heading, body(), button(w.button.prices, page("prices")), note("data", w.mail.member_ended.data)];
    case "pause_fee":
      return [heading, lines("pause", [n.from, "{{pause.from_on}}"], [n.until, "{{pause.until_on}}"], [n.toPay, "{A}"]), body(), ...pay];
    case "pause_booked":
      return [heading, lines("pause", [n.from, "{{pause.from_on}}"], [n.until, "{{pause.until_on}}"]), body(), membership];
    case "pause_ending":
      return [heading, body(), membership];
    case "resumed":
      return [heading, body(), timetable];
    case "house_rules":
      return [heading, body(), account];
    case "child_added":
    case "guardian_confirm":
    case "link_asked":
      return [heading, body(), button(w.button.account, page("account/family"))];
    case "of_age_asked":
    case "came_of_age":
      return [heading, body(), account];
    case "staff_substitute":
      return [heading, classFacts, body(), button(w.button.staff, "{{staff_url}}today")];
    case "staff_cancelled":
      return [heading, classFacts, when("session.change_note", para("why", "{{session.change_note}}")), body(), button(w.button.staff, "{{staff_url}}today")];
    case "staff_no_pay_rule":
      return [heading, body(), button(w.button.staff, "{{staff_url}}today")];
  }
}

function letter(kind: OwnKind, tag: Tag): Letter {
  const w = MAIL_WORDS[tag];
  const words = w.mail[kind];
  const why = isStaff(kind) ? w.why.staff : CLASS_KINDS.has(kind) ? w.why.cls : w.why.account;
  return { subject: fillMarks(words.s, MARKS[kind]), preheader: fillMarks(words.p, MARKS[kind]), blocks: blocks(kind, tag), footer: footer(why) };
}

/** What must stay in a copy the owner edits: Adminium puts a dropped one back. */
const MUST_CARRY: Partial<Record<OwnKind, string[]>> = {
  receipt: ["terms", "withdraw", "form"],
  member_welcome: ["terms", "withdraw", "form"],
  fee: ["less"],
};

// ── the receipt of a withdrawal sent with no sign-in: the law asks for it at once ──
const CONTRACT = { "en-US": "Contract, as you typed it", "de-DE": "Vertrag, wie eingegeben", "fr-FR": "Contrat, tel que saisi", "da-DK": "Aftale, som skrevet", "cs-CZ": "Smlouva, jak byla napsána", "ar-EG": "العقد كما كُتب", "zh-CN": "合同（按填写原样）", "zh-TW": "合約（依填寫原樣）" };
const say = (letter: Letter, swaps: [string, string][]): Letter =>
  JSON.parse(JSON.stringify(letter), (_key, value: unknown) => (typeof value === "string" ? swaps.reduce((s, [from, to]) => s.replaceAll(from, to), value) : value)) as Letter;
/** In English the kit says "cancellation" for both; here a cancellation is another page, so the receipt says "withdrawal". */
const OUR_ENGLISH: [string, string][] = [["Cancelling", "Withdrawing from"], ["your cancellation", "your withdrawal"], ["checks it against the order", "checks it against your contract"], ["was cancelled", "was withdrawn from"]];
/** The kit's German says "Sie"; the studio says "du" everywhere it speaks for itself. */
const OUR_GERMAN: [string, string][] = [
  ["Dies ist Ihre Eingangsbestätigung. Sie wiederholt, was Sie uns geschickt haben, so wie Sie es eingegeben haben.", "Dies ist deine Eingangsbestätigung. Sie wiederholt, was du uns geschickt hast, so wie du es eingegeben hast."],
  ["Dies ist Ihre Eingangsbestätigung.", "Dies ist deine Eingangsbestätigung."],
  ["prüft ihn anhand der Bestellung und antwortet Ihnen.", "prüft ihn anhand deines Vertrags und antwortet dir."],
  ["Ihr Widerruf", "Dein Widerruf"],
  ["Ihr Name", "Dein Name"],
  ["Sie erhalten diese E-Mail", "Du bekommst diese E-Mail"],
];

function withdrawalNotice() {
  const foot = Object.fromEntries(LOCALES.map((tag) => [tag, "{{appName}} · {{practice.address|}} · {{practice.email|}}"]));
  const made = receiptTemplate({ key: templateKey("withdrawal_notice"), identity: IDENTITY, orderNumber: CONTRACT, footer: foot }) as unknown as { key: string; locales: Record<string, Letter> };
  return { ...made, name: l(MAIL_KINDS.withdrawal_notice), brand: BRAND, locales: { ...made.locales, "en-US": say(made.locales["en-US"]!, OUR_ENGLISH), "de-DE": say(made.locales["de-DE"]!, OUR_GERMAN) } };
}

/** The studio's own name and address, its logo where Adminium has one, and Tempo's accent in place of Adminium's. */
export const BRAND = { name: "", mark: "logo", accent: "#1f4e79", fromName: "", fromEmail: "" };

export function emailTemplates() {
  return [
    ...OWN_KINDS.map((kind) => ({
      key: templateKey(kind),
      name: l(MAIL_KINDS[kind]),
      brand: BRAND,
      ...(MUST_CARRY[kind] === undefined ? {} : { mustCarry: MUST_CARRY[kind] }),
      locales: Object.fromEntries(LOCALES.map((tag) => [tag, letter(kind, tag)])) as Record<string, Letter>,
    })),
    withdrawalNotice(),
  ];
}
