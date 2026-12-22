import { MORE_ROOM } from "./outbox-room.ts";

/**
 * Every e-mail and text the studio sends of its own, by kind. Adminium writes some itself, and they are not here: the
 * sign-in code, the receipt of a cancelled contract, a decision about a serious reason, a new price and its reminder, and
 * the yearly question about health answers.
 */
const MAILS = {
  // a class: to the person and to their active guardians, never to whoever only pays
  booked: "Booked",
  reminder: "Reminder",
  booking_cancelled: "Booking cancelled",
  late_cancel: "Cancelled late",
  no_show: "Missed class",
  class_cancelled: "Class cancelled",
  class_moved: "Class moved",
  substitute: "Another instructor",
  list_joined: "On the waiting list",
  list_booked: "Moved up and booked",
  list_offer: "A place to claim",
  list_skipped: "A place that couldn't be booked",
  list_closed: "Waiting list closed",
  blocked: "Booking paused",
  // money
  fee: "Flat fee",
  fee_waived: "Flat fee waived",
  purchase_link: "Purchase prepared at the desk",
  receipt: "Purchase",
  owed: "Payment came back",
  withdrawal: "Withdrawal received",
  withdrawal_notice: "Withdrawal sent by form: receipt",
  first_visit: "After the first visit",
  // memberships
  member_welcome: "Membership: welcome",
  member_failed: "Membership: payment failed",
  member_lapsed: "Membership: on hold",
  member_ending: "Membership: ending",
  member_ended: "Membership: ended",
  pause_fee: "Pause: fee to pay",
  pause_booked: "Pause booked",
  pause_ending: "Pause ending",
  resumed: "Membership running again",
  proof_link: "Cancellation: where to send a document",
  // people
  house_rules: "House rules changed",
  child_added: "Child added",
  guardian_confirm: "Guardian asked to confirm",
  link_asked: "Guardian link asked for",
  of_age_asked: "Of age: may the guardian go on",
  came_of_age: "Came of age",
  // staff
  staff_substitute: "Staff: you teach a class",
  staff_cancelled: "Staff: class cancelled",
  staff_no_pay_rule: "Staff: no pay rule",
};
/** Written, and in the manifest once an outbox may hold more (`outbox-room.ts`). */
export const MAILS_WITH_ROOM = { debit_failed: "Payment taken back by the bank" };
export const MAIL_KINDS = { ...MAILS, ...(MORE_ROOM ? MAILS_WITH_ROOM : {}) } as typeof MAILS & typeof MAILS_WITH_ROOM;
export type MailKind = keyof typeof MAIL_KINDS;
/** A text beside an e-mail of the same event, only to a person who said yes to texts. */
export const TEXT_KINDS = {
  reminder_text: "Text: reminder",
  list_booked_text: "Text: moved up and booked",
  list_offer_text: "Text: a place to claim",
  class_cancelled_text: "Text: class cancelled",
};
export type TextKind = keyof typeof TEXT_KINDS;
export const templateKey = (kind: string): string => `fitness-${kind.replaceAll("_", "-")}`;
