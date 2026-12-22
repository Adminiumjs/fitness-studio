/**
 * What queues each of the studio's e-mails and texts, and who gets it.
 *
 * A mail about a class goes to the person booked and to every guardian whose link is active, each their own copy: never to
 * the payer as a payer, who may be a parent with no link any more and must not learn where a child will be. A child has no
 * address, so their own copy ends as "no e-mail on file" and the guardians' go. What is owed goes to whoever owes it, alone.
 *
 * How many producers an outbox may hold is in `outbox-room.ts`. What waits for Adminium is in `outbox-waits.ts`, with the producers it will need.
 */
import { receiptProducer } from "@adminiumjs/legal-kit/manifest";

import { MAIL_KINDS, TEXT_KINDS, templateKey, type MailKind, type TextKind } from "./mail-kinds.ts";
import { MORE_ROOM } from "./outbox-room.ts";

type Producer = Record<string, unknown> & { kind: string; link: string };
type Event = Record<string, unknown>;

const GUARDIANS = { table: "guardian_links", from: "child_id", to: "guardian_id", where: [{ column: "state", in: ["active"] }] };
const THEMSELF = { table: "people", from: "id", to: "id" };
/** One event told twice over: to the person a row names, and to their guardians. */
const toBoth = (kind: MailKind, link: string, event: Event, from = "person_id"): Producer[] => [
  { kind, link, ...event, each: { from, through: [THEMSELF] } },
  { kind, link, ...event, each: { from, through: [GUARDIANS] } },
];
/** Something about a class, told to everybody who has a place in it and to their guardians. */
const toTheClass = (kind: MailKind, event: Event): Producer[] => {
  const booked = { table: "bookings", from: "session_id", to: "person_id", where: [{ column: "state", in: ["held", "booked"] }] };
  return [
    { kind, link: "session_id", ...event, each: { from: "id", through: [booked] } },
    { kind, link: "session_id", ...event, each: { from: "id", through: [booked, GUARDIANS] } },
  ];
};

/** Every time it gets there: booking again after a cancel is the same row, moved back. */
const bookingTo = (state: string): Event => ({ onChange: { table: "bookings", column: "state", to: state }, repeat: true });
const NOT_FROM_THE_LIST = { column: "channel", in: ["online", "desk"] };
const gone = (...states: string[]) => [{ column: "state", in: states, reason: "no-longer-needed" }];
const NIGHT = { from: { table: "settings", column: "quiet_from" }, to: { table: "settings", column: "quiet_to" } };
const REMINDER = { before: { table: "bookings", at: "starts_at", lead: { via: "class_type_id", table: "class_types", column: "reminder_hours", fallback: { table: "settings", column: "reminder_hours" }, max: 72 }, where: [{ column: "state", eq: "booked" }, { column: "reminds", eq: 1 }] } };
const listTo = (state: string): Event => ({ onChange: { table: "waiting_list", column: "state", to: state }, repeat: true });
const memberTo = (status: string | string[]): Event => ({ onChange: { table: "memberships", column: "status", to: status }, recipient: { column: "email", language: "language" } });
const pauseTo = (state: string): Event => ({ onChange: { table: "pauses", column: "state", to: state }, recipient: { column: "payer_email", language: "language" } });
const INSTRUCTOR = { from: "instructor_id", user: { table: "instructors", column: "user_id" } };

/** Written, and in once an outbox may hold more (`outbox-room.ts`). */
export const WITH_ROOM: Producer[] = [
  // The bank took a membership's payment back after it was paid: a debit returned late, or a charge disputed and lost. What is open then, the studio writes itself (`owed`).
  { kind: "debit_failed", link: "period_id", onChange: { table: "membership_periods", column: "came_back", to: 1 }, recipient: { column: "holder_email", language: "language" } },
];

export const PRODUCERS: Producer[] = [
  // ── a class ──
  // A place taken a moment before the class by somebody at the desk needs no mail: they are let in at once.
  ...toBoth("booked", "booking_id", { onCreate: { table: "bookings", where: [{ column: "state", eq: "booked" }, NOT_FROM_THE_LIST] }, holdSeconds: 60, dropWhen: gone("attended", "cancelled", "late_cancelled", "class_cancelled") }),
  // One that waited for its payment, or was cancelled before.
  ...toBoth("booked", "booking_id", { ...bookingTo("booked"), holdSeconds: 60, dropWhen: gone("attended", "cancelled", "late_cancelled", "class_cancelled") }),
  ...toBoth("reminder", "booking_id", { ...REMINDER, optIn: true }),
  ...toBoth("booking_cancelled", "booking_id", bookingTo("cancelled")),
  // Excusing it, or somebody taking the place, in the same minute changes what the mail has to say.
  ...toBoth("late_cancel", "booking_id", { ...bookingTo("late_cancelled"), holdSeconds: 60, dropWhen: gone("booked", "class_cancelled") }),
  // Set by the clock ten minutes into the class, and put right by the instructor when somebody was there after all.
  ...toBoth("no_show", "booking_id", { ...bookingTo("no_show"), holdSeconds: 3600, dropWhen: gone("attended", "booked", "class_cancelled") }),
  ...toBoth("class_cancelled", "booking_id", bookingTo("class_cancelled")),
  ...toTheClass("class_moved", { onChange: { table: "sessions", columns: ["starts_at", "room_id"], changed: true, where: [{ column: "state", eq: "planned" }, { column: "tell_members", eq: true }] }, repeat: true, was: ["starts_at"] }),
  ...toTheClass("substitute", { onChange: { table: "sessions", columns: ["instructor_id"], changed: true, where: [{ column: "state", eq: "planned" }, { column: "tell_members", eq: true }, { column: "instructor_id", isNull: false }] }, repeat: true }),
  // ── the waiting list ──
  ...toBoth("list_joined", "waiting_id", { onCreate: { table: "waiting_list", where: { column: "state", eq: "waiting" } } }),
  // Booked or passed over at night, they read it in the morning: the list books nobody then who would have no time to say no.
  ...toBoth("list_booked", "booking_id", { onCreate: { table: "bookings", where: [{ column: "state", eq: "booked" }, { column: "channel", eq: "list" }] }, quiet: NIGHT }),
  ...toBoth("list_offer", "waiting_id", { ...listTo("offered"), dropWhen: gone("booked", "left", "closed"), holdSeconds: 5 }),
  // Passed over, once: they go on waiting.
  ...toBoth("list_skipped", "waiting_id", { onChange: { table: "waiting_list", columns: ["passed_at"], changed: true, where: { column: "passed_at", isNull: false } }, quiet: NIGHT }),
  ...toBoth("list_closed", "waiting_id", listTo("closed")),
  ...toBoth("blocked", "about_id", { onChange: { table: "people", columns: ["blocked_until"], changed: true, where: { column: "blocked_until", isNull: false } }, repeat: true, holdSeconds: 30, dropWhen: [{ column: "blocked_until", isNull: true, reason: "no-longer-needed" }] }, "id"),
  // ── money ──
  // Asked for once the time in which the studio may drop it has passed, and never when it was dropped or paid by then.
  { kind: "fee", link: "fee_id", onChange: { table: "fees", column: "state", to: "unpaid" }, repeat: true, holdSeconds: 60, dropWhen: [{ column: "state", in: ["paid"], reason: "paid" }, { column: "state", in: ["waived", "refunded"], reason: "void" }] },
  { kind: "fee_waived", link: "fee_id", onChange: { table: "fees", column: "state", to: "waived" }, repeat: true },
  // Put together at the desk: its buyer opens it signed in as themself, ticks and pays.
  { kind: "purchase_link", link: "order_id", onCreate: { table: "orders", where: { column: "channel", eq: "link" } }, holdSeconds: 5, dropWhen: [{ column: "state", in: ["paid"], reason: "paid" }, { column: "state", in: ["lapsed"], reason: "no-longer-needed" }] },
  { kind: "receipt", link: "order_id", onChange: { table: "orders", column: "state", to: "paid" } },
  { kind: "owed", link: "owed_id", onCreate: { table: "owed", where: { column: "state", eq: "unpaid" } }, holdSeconds: 60, dropWhen: [{ column: "state", in: ["paid"], reason: "paid" }, { column: "state", in: ["waived"], reason: "void" }] },
  { kind: "withdrawal", link: "withdrawal_id", onCreate: { table: "withdrawals" } },
  { ...receiptProducer({ kind: "withdrawal_notice", table: "withdrawal_notices" }), kind: "withdrawal_notice", link: "notice_id" },
  // Once a person, whichever class was their first; off until the studio wants it, and only to those who said yes to offers.
  { kind: "first_visit", link: "about_id", onChange: { table: "bookings", via: "person_id", column: "state", to: "attended" }, gate: { setting: { table: "settings", column: "follow_up_on" } }, each: { from: "person_id", through: [THEMSELF] } },
  // ── memberships, to whoever the contract is with ──
  { kind: "member_welcome", link: "membership_id", ...memberTo(["trial", "active"]) },
  { kind: "member_failed", link: "membership_id", ...memberTo("past_due"), repeat: true },
  { kind: "member_lapsed", link: "membership_id", ...memberTo("lapsed"), repeat: true },
  { kind: "member_ending", link: "membership_id", ...memberTo("ending"), repeat: true },
  { kind: "member_ended", link: "membership_id", ...memberTo("ended") },
  { kind: "pause_fee", link: "pause_id", onCreate: { table: "pauses", where: { column: "state", eq: "unpaid" } }, recipient: { column: "payer_email", language: "language" } },
  { kind: "pause_booked", link: "pause_id", onCreate: { table: "pauses", where: { column: "state", eq: "booked" } }, recipient: { column: "payer_email", language: "language" } },
  { kind: "pause_booked", link: "pause_id", ...pauseTo("booked") },
  // On its last day: a pause ends by the calendar, not by the clock.
  { kind: "pause_ending", link: "pause_id", ...pauseTo("running"), due: { date: "until_on", days: 0, at: "09:00" }, dropWhen: gone("over", "dropped") },
  { kind: "resumed", link: "pause_id", ...pauseTo("over") },
  // ── people ──
  // Everybody who signed the version that is replaced.
  { kind: "house_rules", link: "rules_id", onChange: { table: "house_rules", column: "state", to: "replaced" }, each: { from: "id", through: [{ table: "rule_signatures", from: "rules_id", to: "person_id" }] } },
  { kind: "child_added", link: "link_id", onCreate: { table: "guardian_links", where: [{ column: "state", eq: "active" }, { column: "started_by", eq: "guardian" }] }, each: { from: "id", through: [{ table: "guardian_links", from: "id", to: "guardian_id" }] } },
  { kind: "guardian_confirm", link: "link_id", onCreate: { table: "guardian_links", where: [{ column: "state", eq: "invited" }, { column: "started_by", eq: "desk" }] }, each: { from: "id", through: [{ table: "guardian_links", from: "id", to: "guardian_id" }] } },
  // Asked for by a guardian on the page: told to both ends, and it names nobody, since anybody can type an address there.
  ...["guardian_id", "child_id"].map((to) => ({ kind: "link_asked", link: "link_id", onCreate: { table: "guardian_links", where: [{ column: "state", eq: "invited" }, { column: "started_by", eq: "guardian" }] }, each: { from: "id", through: [{ table: "guardian_links", from: "id", to }] } })),
  { kind: "of_age_asked", link: "link_id", onChange: { table: "guardian_links", columns: ["of_age_asked_at"], changed: true, where: { column: "of_age_asked_at", isNull: false } }, each: { from: "id", through: [{ table: "guardian_links", from: "id", to: "child_id" }] } },
  { kind: "came_of_age", link: "link_id", onChange: { table: "guardian_links", column: "state", to: "ended", where: { column: "ended_by", eq: "age" } }, each: { from: "id", through: [{ table: "guardian_links", from: "id", to: "child_id" }] } },
  { kind: "came_of_age", link: "link_id", onChange: { table: "guardian_links", column: "state", to: "ended", where: { column: "ended_by", eq: "age" } }, each: { from: "id", through: [{ table: "guardian_links", from: "id", to: "guardian_id" }] } },
  // ── staff ──
  { kind: "staff_substitute", link: "session_id", onChange: { table: "sessions", columns: ["instructor_id"], changed: true, where: [{ column: "state", eq: "planned" }, { column: "substitute", eq: 1 }] }, repeat: true, staff: INSTRUCTOR },
  { kind: "staff_cancelled", link: "session_id", onChange: { table: "sessions", column: "state", to: "cancelled" }, staff: INSTRUCTOR },
  // To the studio's own address, once an instructor.
  { kind: "staff_no_pay_rule", link: "instructor_id", onCreate: { table: "sessions", via: "instructor_id", where: { column: "pay_missing", eq: 1 } }, recipient: { setting: { table: "settings", column: "email" } } },
  // ── a cancellation for a serious reason ──
  // Once, as the request opens; not if it was decided meanwhile. To whoever pays, and it says no reason.
  { kind: "proof_link", link: "request_id", onCreate: { table: "serious_requests", where: { column: "state", eq: "open" } }, recipient: { column: "payer_email", language: "language" }, holdSeconds: 5, dropWhen: gone("decided") },
  ...(MORE_ROOM ? WITH_ROOM : []),
  // ── texts, beside the e-mail, to the person's own number ──
  { kind: "reminder_text", link: "booking_id", ...REMINDER, optIn: true },
  { kind: "list_booked_text", link: "booking_id", onCreate: { table: "bookings", where: [{ column: "state", eq: "booked" }, { column: "channel", eq: "list" }] }, quiet: NIGHT },
  { kind: "list_offer_text", link: "waiting_id", ...listTo("offered"), holdSeconds: 5, dropWhen: gone("booked", "left", "closed") },
  { kind: "class_cancelled_text", link: "booking_id", ...bookingTo("class_cancelled") },
];

const mails = Object.keys(MAIL_KINDS) as MailKind[];
const texts = Object.keys(TEXT_KINDS) as TextKind[];

export const OUTBOX_WORD = {
  table: "outbox",
  columns: { kind: "kind", status: "status", to: "to_address", language: "language", due: "due_at", sentAt: "sent_at", error: "error", skipReason: "skip_reason", subjectOverride: "subject_override", bodyOverride: "body_override", repeatKey: "repeat_key", was: "was", textReason: "text_reason" },
  // The first that can be paid now is what "Pay now" opens.
  links: { fee: "fee_id", owed: "owed_id", pause: "pause_id", booking: "booking_id", waiting: "waiting_id", session: "session_id", order: "order_id", returned: "withdrawal_id", withdrawal: "notice_id", membership: "membership_id", ...(MORE_ROOM ? { period: "period_id" } : {}), rules: "rules_id", guardian_link: "link_id", request: "request_id", about: "about_id", instructor: "instructor_id" },
  recipient: { via: "person_id", table: "people", email: "email", name: "name", language: "language", phone: "phone", optIn: "reminders" },
  settings: { table: "settings", name: "studio_name", replyTo: "email", phone: "phone" },
  pages: { booking: "/", manage: "/account" },
  kinds: Object.fromEntries([...mails, ...texts].map((kind) => [kind, templateKey(kind)])),
  channels: Object.fromEntries(texts.map((kind) => [kind, "sms"])),
  classes: Object.fromEntries([...mails, ...texts].map((kind) => [kind, kind === "first_visit" ? "marketing" : "service"])),
  // A place to take is gone within minutes, and a class called off may be the next one: these don't wait for the morning.
  waiting: ["list_offer_text", "class_cancelled_text"],
  producers: PRODUCERS,
};
