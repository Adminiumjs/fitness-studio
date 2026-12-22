/**
 * What this app needs that no released Adminium can run yet. A word Adminium does not know stays out of `manifest.json`
 * until the release that carries it, so nothing here pretends to be kept.
 *
 * `tables` are named, and not made: they would hold what Adminium cannot yet keep apart from exports, search and the bin.
 */
export interface Pending {
  id: string;
  /** What is missing, in one line. */
  what: string;
  /** What the app does until then. */
  untilThen: string;
  tables?: string[];
}

export const PENDING: Pending[] = [
  { id: "timetable", what: "Classes made from the weekly slots, moved with them, and refused ones reported; a pay rule given later carried to the classes already made", untilThen: "Classes are made by hand; `slot_refusals`, `opens_at` and the other moments of a class are filled by nobody" },
  { id: "book", what: "A booking door that spends the right membership or pack, counts by week or month, and holds online places, ages and pauses", untilThen: "Only staff book" },
  { id: "list", what: "The waiting list that moves on by itself", untilThen: "Staff book the next person" },
  { id: "look-up", what: "A pass read at the door that answers `may come in` without showing the code; a tablet that reaches its own location only", untilThen: "Staff find the booking by name" },
  { id: "sign", what: "The house rules signed on the page, for oneself or for one's child, with the moment written by Adminium", untilThen: "Signed on paper or at the desk; `rule_signatures` is read by its person and written by nobody" },
  { id: "feed", what: "A private calendar address with one member's own classes, which they can replace", untilThen: "The member side offers no calendar" },
  { id: "sell", what: "A pack, an intro offer or a single class bought on the page, and a purchase the desk prepared opened by its link; an intro offer only for a person with no earlier booking or purchase", untilThen: "The page shows the prices and nobody buys there" },
  { id: "age", what: "A minor worked out from the date of birth, refused at every door that sells; the date kept once by its person, or by a guardian for their child, at the first purchase", untilThen: "`people.minor` is set by staff" },
  { id: "pause", what: "A pause members make themselves", untilThen: "Staff pause a membership in Adminium; `pauses` stays empty" },
  { id: "child-membership", what: "A membership whose member is a child and whose payer is the guardian", untilThen: "`memberships.payer_id` is filled by nobody" },
  { id: "start-date", what: "A membership that starts on day 15 when nobody asked to start early", untilThen: "A membership starts at once" },
  { id: "guardian-adds-child", what: "A guardian who adds their own child", untilThen: "The desk adds a child and confirms the link" },
  { id: "room", what: "A second resource of a class: a room holds one class at a time", untilThen: "Only the instructor is checked" },
  { id: "substitute", what: "A class of a location given to another instructor by its manager or front desk: a class is its instructor's row too, and Adminium lets nobody but a full writer put another person in that column", untilThen: "The owner sets a substitute" },
  { id: "hand-ways", what: "Payments recorded by hand held to the ways the studio switched on, everywhere in Adminium", untilThen: "This app's own list has no cash; Adminium's own payment panels still offer it" },
  { id: "special", what: "Health answers and proofs kept out of exports, search, the bin and every list", untilThen: "Neither table is made", tables: ["health_consents", "serious_reason_files"] },
  { id: "proof-door", what: "A word to the app when a cancellation for a serious reason opens and when it is decided", untilThen: "No proof can be asked for" },
  { id: "holidays", what: "Holiday calendars offered to this app", untilThen: "Closures are typed in" },
  { id: "pack-scope", what: "A pack usable from a day, and valid at some locations only (Offers)", untilThen: "A pack is valid at every location from the day it is paid; `pack_product_locations` holds nobody to it" },
  { id: "notes-go", what: "Rows of an app that go by themselves after a time: staff's notes, 30 days after somebody's last membership or pack", untilThen: "The studio deletes them by hand; no e-mail promises more" },
];
