/**
 * What the member side reads and does, in one port.
 *
 * Two sources stand behind it: Adminium, on the studio's browser key (`live.ts`), and the sample studio in memory
 * (`sample-world.ts`). A screen never knows which.
 *
 * The page decides nothing Adminium must decide. Whether somebody may book, what the booking uses, what is left of it,
 * whether a cancel is late and what it then costs, what a purchase costs and when it starts are answers (`BookAnswer`,
 * `CancelAnswer`, `JoinTerms`, …) and the page draws them.
 *
 * A thing Adminium can't do yet is a door that waits (`doors.ts`): on a live install the part is not drawn, and calling
 * it throws `WaitingDoor`. The sample answers it.
 */
import type { DoorId } from "./doors.ts";

/** An instant (ISO). */
export type Moment = string;
/** A calendar day, `YYYY-MM-DD`. */
export type Day = string;

export const LOOKS = ["tempo", "soft", "poster"] as const;
export type Look = (typeof LOOKS)[number];
export type LegalProfile = "de" | "uk" | "us" | "other";

export interface Studio {
  name: string;
  mark: string | null;
  tagline: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  logo: string | null;
  accent: string | null;
  look: Look;
  announcement: string | null;
  currency: string;
  zone: string;
  vatRate: number;
  profile: LegalProfile;
  /** The age from which a person has a sign-in of their own. */
  consentAge: number;
  cancelHours: number;
  strikes: { count: number; days: number; blockDays: number };
  /** The flat fee for a late cancel or a missed class on a membership booking, or null while there is none. */
  fee: number | null;
  quiet: { from: string; to: string } | null;
}

export interface Location {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  directions: string | null;
}
export interface Room {
  id: string;
  locationId: string;
  name: string;
  /** Members choose their spot in this room. */
  pickSpot: boolean;
  /** What a spot is ("reformer", "bike", "mat"), for the picker's heading. */
  spotKind: SpotKind | null;
}
export type SpotKind = "reformer" | "bike" | "mat" | "other";
export interface Instructor {
  id: string;
  name: string;
  teaches: string | null;
  bio: string | null;
  /** The address of their photo, or null where there is none. */
  photo: string | null;
}
export interface ClassType {
  id: string;
  name: string;
  kind: "class" | "kids";
  level: string | null;
  minutes: number;
  icon: string | null;
  /** The address of its picture; without one a page draws the icon. */
  picture: string | null;
  about: string | null;
  bring: string | null;
  ageFrom: number | null;
  ageTo: number | null;
  /** The single price of a class of this type, or null where there is none. */
  dropIn: { name: string; price: number } | null;
}
export interface Closure {
  locationId: string | null;
  from: Day;
  to: Day;
  reason: string;
}

export interface Session {
  id: string;
  typeId: string;
  title: string;
  locationId: string;
  roomId: string;
  instructorId: string | null;
  /** Somebody stands in for the class's usual instructor. */
  sub: boolean;
  startsAt: Moment;
  endsAt: Moment;
  state: "planned" | "taught" | "cancelled";
  places: number;
  /** Places still free to a member online. */
  free: number;
  waiting: number;
  listOn: boolean;
  /** When booking opens: for everybody, and for members (a day earlier, say). Null: open. */
  opensAt: Moment | null;
  membersOpenAt: Moment | null;
  cancelUntil: Moment | null;
  listCutoffAt: Moment | null;
}

/** The studio's facts that change rarely, read once: places, rooms, class types, instructors, closures. */
export interface House {
  locations: Location[];
  rooms: Room[];
  types: ClassType[];
  instructors: Instructor[];
  closures: Closure[];
}

// ── prices ──
export interface Plan {
  id: string;
  name: string;
  description: string | null;
  price: number;
  period: "day" | "week" | "month" | "year";
  every: number;
  joiningFee: number | null;
  /** The minimum term in periods, or null for none. */
  minimum: number | null;
  /** What the minimum term costs in all, the joining fee included, as Adminium works it out. */
  minimumTotal: number | null;
  perWeek: number | null;
  perMonth: number | null;
  /** The class types it covers, or null for every class. */
  covers: string[] | null;
  /** Where it is valid, or null for every location. */
  locations: string[] | null;
  guardiansOnly: boolean;
  pause: PausePolicy | null;
}
export interface PausePolicy {
  perYear: number;
  min: number;
  max: number;
  noticeDays: number;
  fee: number | null;
  /** Whether a pause moves the end of the minimum term. */
  movesTerm: boolean;
}
export interface PackProduct {
  id: string;
  name: string;
  description: string | null;
  price: number;
  classes: number;
  validDays: number;
  /** The kind of classes it covers ("Reformer"), or null for every class. */
  covers: string | null;
  locations: string[] | null;
  intro: boolean;
}
export interface DropIn {
  id: string;
  name: string;
  price: number;
  /** Booked at the desk alone (a private): shown among the prices, never sold on the page. */
  deskOnly: boolean;
}
/** A payment service the studio takes money with. */
export type Service = "stripe" | "paypal" | "gocardless";
export interface PriceList {
  plans: Plan[];
  packs: PackProduct[];
  dropIns: DropIn[];
  /** The ways a membership can be paid; empty while none can be joined online. */
  services: Service[];
  /** Whether a pack or a single class can be paid online now. */
  payOnline: boolean;
  /** For how many years a gift card is good, to the end of the year; null where the studio sells none. */
  giftCardYears: number | null;
}

// ── who is signed in ──
export interface Me {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  language: string | null;
  homeLocationId: string | null;
  /** Booking is stopped until then (too many late cancels or missed classes). */
  blockedUntil: Moment | null;
  /** A young person with a sign-in of their own: who pays for them. They never buy. */
  paidBy: string | null;
  children: Child[];
  /** Guardian links that wait for this person: a guardian who asks to follow them, or to go on now that they are of age. */
  asks: LinkAsk[];
  /** Reminders before a class, and texts beside the e-mails. */
  reminders: boolean;
  texts: boolean;
  /** Children the studio added for them, who are theirs once they say so. */
  toConfirm: ToConfirm[];
  /** Holds a membership that runs: booking opens earlier for them. */
  member: boolean;
}
export interface Messages { reminders: boolean; texts: boolean; phone: string | null }
/** A link the studio made at the desk, waiting for the guardian's own yes. `endsAt`: until when the studio waits for it. */
export interface ToConfirm { linkId: string; name: string; endsAt: Moment | null }
export interface Child {
  id: string;
  name: string;
  born: Day | null;
  age: number | null;
  /** The child's own sign-in: none, invited (with the masked address), or theirs since a day. */
  login: { state: "none" } | { state: "invited"; to: string; until: Moment } | { state: "own"; since: Moment; to: string; invitedAt: Moment };
  rulesSignedAt: Moment | null;
}
/** A guardian link that waits for a grown person's own yes. */
export interface LinkAsk {
  id: string;
  /** Null while Adminium does not say who it is. */
  name: string | null;
  /** Without a yes it ends then. */
  until: Moment | null;
}
export const firstOf = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

// ── booking ──
export type Way = "membership" | "pack" | "single" | "free";
/** Something the person holds that covers a class. */
export interface Holding {
  /** Its handle at Adminium: said back when booking. */
  key: string;
  way: "membership" | "pack";
  name: string;
  /** Classes left on a pack. */
  left: number | null;
  until: Day | null;
  /** How much of a membership's limit is used, where it has one or where Adminium says. */
  used: { count: number; of: number | null; per: "week" | "month" } | null;
  /** What a late cancel costs with it: the class stays used, a flat fee may follow, or nothing. */
  late: LateCost;
}
export type LateCost = { kind: "credit" } | { kind: "fee"; amount: number } | { kind: "price" } | { kind: "nothing" };

export type SpotState = "free" | "taken" | "off";
export interface Spot {
  id: string;
  name: string;
  row: number;
  col: number;
  kind: SpotKind;
  state: SpotState;
  /** An out-of-order spot is back on this day. */
  backOn: Day | null;
}

/** Why a booking is refused, in the words the sheet has for it. */
export type Refusal =
  | { why: "full" }
  | { why: "not-open"; opensAt: Moment; membersOpenAt: Moment | null }
  | { why: "blocked"; until: Moment }
  | { why: "scheduled"; plan: string; startsOn: Day }
  | { why: "paused"; plan: string; until: Day }
  | { why: "age"; from: number | null; to: number | null; age: number | null }
  | { why: "same-time"; title: string; startsAt: Moment; endsAt: Moment; room: string }
  /** Something is still to pay; Adminium says how much only where it knows. */
  | { why: "owes"; amount: number | null }
  /** The class is for an age and nobody knows theirs: the page asks for the date of birth. */
  | { why: "born" }
  | { why: "already" }
  | { why: "limit"; per: "week" | "month"; of: number; again: Day }
  | { why: "over" }
  /** The pack was given back, or the membership has ended: nothing is booked with it, and no late cancel of it taken back. */
  | { why: "gone" }
  /** The payment is on its way and not settled yet: the same press works a moment later. */
  | { why: "paying" }
  /** They hold something that covers it, and not this time or place; or nothing at all, and nothing is sold. */
  | { why: "ask" };

export interface RulesText {
  version: number;
  body: string;
  publishedAt: Moment;
}

/** Adminium's answer to "may this person book this class, and with what?". */
export interface BookAnswer {
  sessionId: string;
  /** Who it is for: null is the signed-in person. */
  forId: string | null;
  may: "book" | "wait" | "no";
  refusal: Refusal | null;
  /** What they hold that covers it, best first. Empty: nothing does. */
  holdings: Holding[];
  /** The room's spots, or null where none is chosen. */
  spots: Spot[] | null;
  /** Free to cancel until then; `free` says whether that is still ahead. */
  cancel: { until: Moment | null; free: boolean };
  /** What can be bought right here when nothing covers it. */
  buy: { intro: PackProduct | null; dropIn: DropIn | null };
  /** They may buy only once their date of birth is known: asked here, at the first purchase. */
  askBorn: boolean;
  /** House rules to sign first. */
  rules: RulesText | null;
  /** The waiting list: how many wait, the place they would take, until when it moves, and until when a cancel is then free. */
  list: { waiting: number; position: number; cutoffAt: Moment; freeUntil: Moment | null } | null;
}
export interface BookInput {
  sessionId: string;
  forId: string | null;
  /** The holding's key; or what is bought in the sheet. */
  with: { holding: string } | { dropIn: string };
  spotId: string | null;
  /** The price the button showed, where one is paid: another one books nothing. */
  price: number | null;
  /** One a press: the same key again answers the first booking and never makes a second. */
  key: string;
}
/** Booked, or a payment page to go to first. */
export type BookDone = { kind: "booked"; booking: Booking } | { kind: "pay"; url: string };

export interface Booking {
  id: string;
  sessionId: string;
  /** Who it is for: null is the signed-in person. */
  forId: string | null;
  title: string;
  startsAt: Moment;
  endsAt: Moment;
  locationId: string;
  roomId: string | null;
  way: Way;
  /** What it used, by name ("Ten Classes"). */
  used: string | null;
  spot: string | null;
  state: "held" | "booked" | "attended" | "no_show" | "cancelled" | "late_cancelled" | "class_cancelled" | "lapsed";
  /** Free to cancel until then. */
  cancelUntil: Moment | null;
  /** It came from the waiting list. */
  promoted: boolean;
  /** The flat fee it left, if one did. */
  fee: { amount: number; state: "waiting" | "unpaid" | "paid" | "waived" | "refunded"; after: Moment | null } | null;
}
export interface Waiting {
  id: string;
  sessionId: string;
  forId: string | null;
  position: number;
  of: number;
  state: "waiting" | "offered";
  offerUntil: Moment | null;
  spot: string | null;
  cutoffAt: Moment | null;
  /** What a place will use when one frees; null when they hold nothing that covers it. */
  uses: string | null;
  way: "membership" | "pack" | null;
  freeUntil: Moment | null;
}
/** Adminium's answer to "what happens if this booking is cancelled now?". */
export interface CancelAnswer {
  outcome: "free" | "late-credit" | "late-fee" | "late-price" | "late-nothing";
  way: Way;
  used: string | null;
  fee: number | null;
  until: Moment | null;
  /** "I can't come for a reason I can show" is offered. */
  excusable: boolean;
}

export interface Pass {
  bookingId: string;
  forId: string | null;
  title: string;
  startsAt: Moment;
  endsAt: Moment;
  roomId: string | null;
  locationId: string;
  spot: string | null;
  validFrom: Moment;
  validTo: Moment;
  /** The code the door reads; null until the pass opens. */
  code: string | null;
}
export interface PassAnswer {
  /** The next class of today, or null. */
  today: Pass | null;
  /** The next class after today, for "your next pass". */
  next: Pass | null;
}

/** A place offered from the waiting list. */
export interface Offer {
  sessionId: string;
  state: "open" | "late" | "taken";
  offeredAt: Moment | null;
  until: Moment | null;
  spot: string | null;
  holding: Holding | null;
  dropIn: DropIn | null;
  cancel: { until: Moment | null; free: boolean };
}
export type OfferDone = { kind: "booked"; booking: Booking; paid: number | null } | { kind: "pay"; url: string } | { kind: "late" } | { kind: "taken" };

// ── memberships, packs, money ──
export type MembershipState = "scheduled" | "active" | "past_due" | "paused" | "ending" | "ended" | "pending";
export interface MembershipView {
  id: string;
  planId: string;
  plan: string;
  /** Whose it is, by first name, where the signed-in person pays for somebody else. */
  forName: string | null;
  state: MembershipState;
  price: number;
  joinedAt: Moment;
  startsOn: Day | null;
  /** Taken on the day it starts. */
  firstCharge: { amount: number; on: Day } | null;
  paidThrough: Day | null;
  endsOn: Day | null;
  cancelledAt: Moment | null;
  minimumEnds: Day | null;
  minimumOver: boolean;
  service: Service | null;
  mandate: { ref: string; state: string; nextDebit: Day | null; noticeDays: number } | null;
  renewalDay: number | null;
  /** `used`: how many this year, where it is known. */
  pause: { from: Day; until: Day; fee: number | null; paidAt: Moment | null; used: number | null; perYear: number } | null;
  priceOffer: { from: number; to: number; on: Day; askedAt: Moment } | null;
  /** What the signed-in person may do with it now, as Adminium says. */
  actions: MembershipAction[];
  /** Withdrawing is offered until this day; null when it is not. */
  withdrawUntil: Day | null;
}
export type MembershipAction = "pause" | "pay-pause" | "resume" | "manage" | "cancel" | "undo-cancel" | "withdraw" | "accept-price" | "pay";

export interface PackView {
  id: string;
  name: string;
  forName: string | null;
  /** For a young person: who bought it for them. */
  from: string | null;
  classes: number;
  /** Null: not known. */
  left: number | null;
  /** Good at these locations only; null: at every one. */
  places: string[] | null;
  usableFrom: Day | null;
  until: Day | null;
  boughtAt: Moment;
  /** The order it was bought with, for a withdrawal. */
  orderId: string | null;
  withdrawUntil: Day | null;
  /** Unknown: paid for, and Offers has no count of it, so nothing is promised of it. */
  state: "ready" | "waiting" | "used" | "ended" | "withdrawn" | "unknown";
  endedAt: Moment | null;
}
export interface FeeView {
  id: string;
  title: string;
  classAt: Moment;
  amount: number;
  /** Not sent yet (the studio may still let it go), or to pay. */
  state: "waiting" | "unpaid";
  sentAt: Moment | null;
  waiveUntil: Moment | null;
}
export interface OwedView {
  id: string;
  amount: number;
  bankCharge: number;
  total: number;
  /** The month the debit was for. */
  period: Day | null;
}
export interface Receipt {
  id: string;
  /** What was paid for: a plan, a pack, a class; `flatFee` when it was the fee for one. */
  what: string;
  flatFee: boolean;
  /** The days it paid for, on a membership. */
  span: { from: Day; to: Day } | null;
  forName: string | null;
  paidAt: Moment;
  service: Service | null;
  amount: number;
  /** The receipt's document can be opened. */
  document: boolean;
}
export interface Withdrawn {
  id: string;
  what: string;
  receivedAt: Moment;
  used: number | null;
  of: number | null;
  paid: number;
  refund: number;
  refundBy: Day;
  refundedAt: Moment | null;
  sentTo: string | null;
}
export interface Wallet {
  memberships: MembershipView[];
  packs: PackView[];
  fees: FeeView[];
  owed: OwedView[];
  /** Whether a fee or what is owed can be paid online now; if not, the studio takes it. */
  payOnline: boolean;
  receipts: Receipt[];
  withdrawals: Withdrawn[];
}

/** Adminium's answer to "what would this pause be?", for each length the plan allows. */
export interface PauseAnswer {
  membershipId: string;
  perYear: number;
  left: number;
  startsOn: Day;
  lengths: { periods: number; until: Day; minimumEnds: Day | null }[];
  fee: number | null;
  noticeDays: number;
  /** Whether the minimum term's end moves with it. */
  movesTerm: boolean;
}

// ── joining and buying ──
export interface JoinInput {
  what: { plan: string } | { pack: string } | { link: string };
  forId: string | null;
}
/** What the contract would be, as Adminium answers it: once with the early start ticked, once without. */
export interface JoinTerms {
  kind: "plan" | "pack";
  id: string;
  /** For whom: a child the person pays for, or null for themselves. */
  forId: string | null;
  price: number;
  /** Empty: it can't be paid online now. `service` null: Adminium's payment page shows the ways there are. */
  services: { service: Service | null; noticeDays: number | null; pause: boolean }[];
  /**
   * Whether an early start must be asked for: then it is offered unticked, and without the tick the contract starts on
   * the fifteenth day after this one. Where the law asks nothing, it starts at once.
   */
  asksEarly: boolean;
  /** An intro offer, and they are not new here: it can't be bought, whatever ways to pay there are. */
  newOnly: boolean;
  /** Nobody may buy before their date of birth is known: asked on the page first. */
  askBorn: boolean;
  /** Somebody under age never buys: their guardian does. */
  minor: boolean;
  /** With the tick it starts today; without it on the fifteenth day. */
  early: JoinDates;
  later: JoinDates;
  rules: RulesText | null;
  signed: Moment | null;
  /** Whether the optional health answers are asked (off by default). */
  health: boolean;
  /** For a link the desk prepared: when, and by whom it was sent. */
  prepared: { at: Moment } | null;
}
export interface JoinDates {
  startsOn: Day;
  minimumEnds: Day | null;
  firstCharge: { amount: number; on: Day };
  /** The first reminder of the next six months (United Kingdom). */
  remindBy: Day | null;
  coolingOffUntil: Day;
}
export interface JoinConsent {
  service: Service | null;
  early: boolean;
  /** The typed name that signs the house rules, where they are signed here. */
  signature: string | null;
  /** The optional health consent: null when it was not asked. */
  health: boolean | null;
}
export type JoinDone = { kind: "pay"; url: string } | { kind: "done"; startsOn: Day };

// ── leaving ──
export interface CancelForm {
  kind: "ordinary" | "extraordinary";
  reason: string | null;
  name: string;
  email: string;
  contract: string;
  endsOn: Day | null;
}
export interface CancelReceipt extends CancelForm {
  receivedAt: Moment;
  sentTo: string;
}
/** A contract that can still be withdrawn from. */
export interface Withdrawable {
  kind: "membership" | "pack";
  id: string;
  name: string;
  madeAt: Moment;
  price: number;
  until: Day;
}
export interface WithdrawReceipt {
  receivedAt: Moment;
  what: string;
  used: number | null;
  of: number | null;
  paid: number | null;
  refund: number | null;
  sentTo: string;
}
/** A withdrawal sent with no sign-in: kept as typed, looked up nowhere, answered the same for everybody. */
export interface Notice {
  name: string;
  /** The contract in their own words, or the number on its receipt. */
  contract: string;
  email: string;
}
export interface NoticeReceipt extends Notice {
  number: string | null;
  receivedAt: Moment;
}
/** Asked too often from one address or one place: nothing was kept. */
export class TooMany extends Error {}
/** The studio answered, and asks for a pause: too much was asked from this address in a minute. Not a line that is down. */
export const isBusy = (error: unknown): boolean => error instanceof TooMany || (typeof error === "object" && error !== null && (error as { status?: unknown }).status === 429);
/** A withdrawal that wasn't made: `busy`, pressed again it may be; `already`, it was before; `closed`, its time or its classes are over. */
export class NotWithdrawn extends Error {
  readonly why: "busy" | "already" | "closed";
  constructor(why: "busy" | "already" | "closed", cause?: unknown) {
    super(why, { cause });
    this.why = why;
  }
}
/** The page a member sends a proof on. */
export interface ProofPage {
  plan: string;
  request: string;
  receivedAt: Moment;
  state: "open" | "sent" | "decided" | "expired";
  until: Moment;
  /** `name`: known only on the page that has just sent it. */
  file: { name: string | null; at: Moment | null } | null;
}

// ── the account ──
export interface HealthQuestion {
  id: string;
  kind: "short" | "long" | "one" | "several" | "date" | "number";
  label: string;
  help: string | null;
  required: boolean;
  choices: { id: string; label: string }[];
  /** Asked only after this answer to an earlier question. */
  shownFor: { question: string; is: (value: unknown) => boolean } | null;
}
export type HealthValues = Record<string, unknown>;
/** The studio's optional health questions, and what somebody chose to say. */
export interface HealthView {
  /** Null: nothing is asked now; what was said before may still be read and taken back. */
  form: { language: string; intro: string | null; questions: HealthQuestion[]; consent: string; version: number } | null;
  given: {
    /** The mark of these answers, sent back with a yes to them. */
    seen: string;
    /** Waits for the second yes: nobody on the staff reads it until then. */
    waiting: boolean;
    /** The yes that is waited for is this reader's. */
    yours: boolean;
    lines: { question: string; answer: string }[];
    values: HealthValues;
    confirmedOn: Day | null;
    /** Deleted then, unless somebody says it is still right. */
    keptUntil: Day | null;
  } | null;
  /** Why this person can't answer now: their guardian does, or their date of birth is not known. */
  stop: "guardian" | "born" | null;
  /** Both a young person and their guardian agree. */
  both: boolean;
}
export interface AccountView {
  rules: { version: number; from: Moment; signedAt: Moment | null; body: string } | null;
  /** Null: the studio asks no health questions. */
  health: HealthView | null;
  keptSignedIn: boolean;
}

export type LegalKind = "notice" | "privacy" | "terms" | "withdrawal" | "accessibility";
export interface LegalText {
  body: string;
  version: number | null;
  publishedAt: Moment | null;
  /** The language it was written in, where it is known. */
  language: string | null;
}
export type LegalShelf = Partial<Record<LegalKind, LegalText>>;

export type SignInProblem = "too-soon" | "no-mail" | "locked" | "expired" | "offline" | "elsewhere" | "step-up" | "other";
export class SignInError extends Error {
  readonly problem: SignInProblem;
  readonly home: string | null;
  constructor(problem: SignInProblem, home: string | null = null) {
    super(problem);
    this.problem = problem;
    this.home = home;
  }
}
/** A door Adminium doesn't have yet, asked on a live install. */
export class WaitingDoor extends Error {
  readonly door: DoorId;
  constructor(door: DoorId) {
    super(`waits for: ${door}`);
    this.door = door;
  }
}
/** Adminium said no between the answer and the press; the screen asks again and draws the new answer. */
export class Refused extends Error {
  readonly refusal: Refusal;
  constructor(refusal: Refusal, cause?: unknown) {
    super(refusal.why, cause === undefined ? undefined : { cause });
    this.refusal = refusal;
  }
}

/** The free time to cancel ended while the sheet was open: what it costs now. */
/** What somebody said yes to was changed since it was shown. */
export class Changed extends Error {}

export class Late extends Error {
  readonly answer: CancelAnswer;
  constructor(answer: CancelAnswer) {
    super("late");
    this.answer = answer;
  }
}

export interface MemberPort {
  readonly source: "sample" | "live";
  /** Whether a door is there on this build. */
  has(door: DoorId): boolean;
  /** Now, in milliseconds: Adminium's clock on a live install, the sample's Thursday afternoon otherwise. */
  now(): number;

  studio(): Promise<Studio>;
  house(): Promise<House>;
  /** The classes that start on the days `from`–`to`, at every location. Children's classes only for somebody with a child. */
  sessions(from: Day, to: Day): Promise<Session[]>;
  prices(): Promise<PriceList>;
  legal(): Promise<LegalShelf>;

  // signing in
  me(): Promise<Me | null>;
  sendCode(email: string, language: string): Promise<void>;
  checkCode(email: string, code: string, keep: boolean): Promise<{ ok: true } | { ok: false; triesLeft: number }>;
  openLink(token: string): Promise<boolean>;
  /** Whether the age question is still open for this person. */
  ageAsked(): Promise<boolean>;
  confirmAge(oldEnough: boolean): Promise<void>;
  signOut(everywhere: boolean): Promise<void>;

  // booking
  bookings(): Promise<Booking[]>;
  waiting(): Promise<Waiting[]>;
  mayBook(sessionId: string, forId: string | null): Promise<BookAnswer>;
  sign(version: number, name: string, forId: string | null): Promise<Moment>;
  book(input: BookInput): Promise<BookDone>;
  joinList(sessionId: string, forId: string | null, key: string): Promise<Waiting>;
  leaveList(place: Waiting): Promise<void>;
  mayCancel(booking: Booking): Promise<CancelAnswer>;
  /**
   * Cancel, having read `answer`: when the free time ran out between the two, nothing is cancelled and `Late` is thrown
   * with the new answer. `reasonToShow`: they have a reason the studio may ask to see; the fee waits for its answer.
   * `byStudio`: the price comes back from the studio itself, since it was not paid online.
   */
  cancel(booking: Booking, answer: CancelAnswer, reasonToShow: boolean): Promise<{ byStudio: boolean }>;
  /** Keep a date of birth, once: one's own, or one's child's. */
  saveBorn(born: Day, forId: string | null): Promise<void>;
  offer(sessionId: string): Promise<Offer | null>;
  takeOffer(sessionId: string): Promise<OfferDone>;
  passOffer(sessionId: string): Promise<void>;
  pass(forId: string | null): Promise<PassAnswer>;
  feed(): Promise<string>;
  resetFeed(): Promise<string>;

  // money
  wallet(): Promise<Wallet>;
  mayPause(membershipId: string): Promise<PauseAnswer>;
  pause(membershipId: string, periods: number): Promise<{ url: string | null }>;
  /** The payment page of a period that is due. */
  payDue(membershipId: string): Promise<{ url: string | null }>;
  /** The payment page of a pause that waits for its fee. */
  payPause(membershipId: string): Promise<{ url: string | null }>;
  /** Take a pause back before it begins, or end one that runs. */
  resume(membershipId: string): Promise<{ url: string | null }>;
  answerPrice(membershipId: string, accept: boolean): Promise<void>;
  manage(membershipId: string): Promise<{ url: string | null }>;
  /** Take a cancellation back while the membership still runs. */
  keep(membershipId: string): Promise<{ url: string | null }>;
  pay(what: { fee: string } | { owed: string }): Promise<{ url: string | null }>;
  receipt(id: string): Promise<Blob>;
  joinTerms(input: JoinInput): Promise<JoinTerms | null>;
  join(input: JoinInput, consent: JoinConsent): Promise<JoinDone>;

  // leaving
  cancelContract(form: CancelForm, language: string): Promise<CancelReceipt>;
  withdrawable(): Promise<Withdrawable[]>;
  withdraw(what: Withdrawable, name: string, email: string, language: string): Promise<WithdrawReceipt>;
  /** Anybody's withdrawal, signed in or not. `key`: the same press sent twice is one. */
  withdrawNotice(notice: Notice, language: string, key: string): Promise<NoticeReceipt>;
  proof(ref: string): Promise<ProofPage | null>;
  sendProof(ref: string, file: File): Promise<ProofPage>;

  // the account
  account(): Promise<AccountView>;
  saveDetails(details: { name: string; phone: string | null; homeLocationId: string | null }): Promise<void>;
  /** The home location of somebody who has none yet: until then no front desk finds them, nor what they buy. */
  keepHome(locationId: string): Promise<void>;
  /** Texts go to this number and nowhere else, so a yes to texts and its number are saved together. */
  saveMessages(messages: Messages): Promise<void>;
  saveLanguage(language: string): Promise<void>;
  /** The health questions of a child one follows, or one's own. */
  health(forId: string | null): Promise<HealthView | null>;
  /** Kept only with the yes to `version`'s words. `waiting`: a second person has to agree first. */
  saveHealth(values: HealthValues, version: number, language: string, forId: string | null): Promise<"kept" | "waiting">;
  /** The second yes, or "still right" for another year. */
  /** `seen`: the mark of the answers as they were shown. Refused as `changed` when they were given again since. */
  agreeHealth(what: "agree" | "confirm", version: number, seen: string, forId: string | null): Promise<void>;
  dropHealth(forId: string | null): Promise<void>;
  /** One's own data as a file. A `SignInError` "step-up" asks for a fresh sign-in first, as does `erase`. */
  download(): Promise<{ blob: Blob; filename: string }>;
  /** Empty one's own details and end every sign-in. `kept`: packs and gift cards that keep the name until they are used up. */
  erase(): Promise<{ kept: number }>;
  addChild(name: string, born: Day): Promise<void>;
  /** Yes, I look after this child. A `SignInError` "step-up" asks for a fresh sign-in first: it is the mailbox that is proved. */
  confirmChild(linkId: string): Promise<void>;
  inviteTeen(childId: string, email: string): Promise<void>;
  /** A sign-in given and not used yet, taken back; any guardian of the child may. */
  takeBackLogin(childId: string): Promise<void>;
  /** Ask a second guardian to follow a child. */
  inviteGuardian(childId: string, email: string): Promise<void>;
  /** Say yes to a link that waits, or end it. */
  answerLink(ask: LinkAsk, yes: boolean): Promise<void>;
}
