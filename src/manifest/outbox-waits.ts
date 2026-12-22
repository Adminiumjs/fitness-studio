/**
 * E-mails the studio should send and cannot yet: what each needs from Adminium or from a table that waits (`pending.ts`), and
 * how many producers it will take. Nothing here is in `manifest.json`.
 */
export interface MailWaits {
  kind: string;
  /** Its entry of `pending.ts`, where it has one. */
  pending: string | null;
  needs: string;
  producers: number;
}
export const MAIL_WAITS: MailWaits[] = [
  { kind: "proof_link", pending: null, needs: "A link on a message to the request it is about: the row is there (`serious_requests`), the page is found under the account until then", producers: 1 },
  { kind: "mandate_active", pending: null, needs: "A mandate set up, replaced or refused, told to the app: the payment service's own events reach no table", producers: 1 },
  { kind: "debit_failed", pending: null, needs: "A direct debit that failed late or was charged back, as a change of the payment's row", producers: 1 },
];
/** Mails somebody else sends: no producer of this app's. Offers says that a pack is running low or ends soon, once the studio switches it on there. */
export const MAILS_OF_OFFERS = ["running low", "ends soon"];
/** What the mails that do go say less than they should, until Adminium can. */
export const MAIL_GAPS: string[] = [
  "Late cancels and missed classes: how many count now (\"1 of 3\"). The mail says the rule, not the number: no column holds it",
  "Joining a list again after leaving it: no second mail, since it is the same row",
  "Joining a list: the place in the line. Only the booking door works it out",
  "An offered place: the spot, and what it costs. The list's row holds neither",
  "A booked class as a calendar file: a mail carries one only for a table whose rows take a time of their own",
  "Welcome to a membership: the day it starts, once a membership can start later",
];
