/**
 * The doors of Adminium the staff screens stand on beyond plain rows, by name, with what each answers.
 *
 * A door that waits names its entry of `src/manifest/pending.ts`; `desk.test.ts` holds the two together. Until Adminium
 * has it, a live page says so in place of the button: a booking, a check-in by pass or a pay link that did not happen is
 * never shown as one that did. When it comes, its line here loses `waits` and its method in `live.ts` is written.
 */
import type { SheetBooking, SheetRefusal, SheetWay } from "../data/answers.ts";
import type { Row } from "../data/rows.ts";
import type { StaffRole } from "./port.ts";

export const STAFF_DOORS = {
  /** What somebody holds for a class, a place booked for them, given up, excused, moved to another spot. */
  book: {},
  /** Whether each person waiting would be booked now, or passed over. */
  list: {},
  /** A pass read at the door: may this person come in? The tablet stands on it alone. */
  pass: {},
  /** The house rules signed on the tablet, or in front of the desk. */
  sign: {},
  /** What a change of the weekly timetable, or a closure, does to the classes made. */
  preview: {},
  /** A class given to another instructor by its manager or the front desk; the owner needs no door for it. */
  substitute: {},
  /** A purchase prepared at the desk, opened by its link. */
  sell: {},
  /** A pack held to some locations. */
  packPlaces: {},
  /** Health answers members chose to share with whoever teaches them. */
  health: {},
  /** The proof of a serious reason. */
  proof: {},
  /** Public holidays copied from a calendar. */
  holidays: {},
} as const satisfies Record<string, { waits?: string }>;

export type StaffDoorId = keyof typeof STAFF_DOORS;
export const STAFF_DOOR_IDS = Object.keys(STAFF_DOORS) as StaffDoorId[];
export const isOpen = (door: StaffDoorId): boolean => (STAFF_DOORS[door] as { waits?: string }).waits === undefined;

/** A door asked on an Adminium that does not have it yet. */
export class DoorWaits extends Error {
  readonly door: StaffDoorId;
  constructor(door: StaffDoorId) {
    super(`waits: ${door}`);
    this.name = "DoorWaits";
    this.door = door;
  }
}
/** Adminium's no to a booking, a cancel or a spot, by its word for why. */
export class DeskRefused extends Error {
  readonly refusal: SheetRefusal;
  constructor(reason: string, params: Record<string, unknown> = {}) {
    super(reason);
    this.name = "DeskRefused";
    this.refusal = { reason, params };
  }
}

/** Somebody the caller reaches by key, or anybody of the studio by their exact address or the code of a pass. */
export type Who = { person: string } | { exact: string };

export interface DeskSheet {
  person: { id: string; name: string; home: string | null };
  /** Who may stand behind the booking: the person, or for a child their guardians. */
  payers: { id: string; name: string }[];
  /** Whatever they hold, it can't be booked. */
  refusal: SheetRefusal | null;
  booking: SheetBooking | null;
  /** Best first. */
  ways: SheetWay[];
  signed: boolean;
  /** Free spots of a room where one is picked, else null. */
  spots: { id: string; name: string }[] | null;
  /** A purchase the desk sent them that isn't paid yet. */
  prepared: { name: string; amount: number; sentAt: string } | null;
}
export type HandWay = "till" | "terminal" | "bank";
/** How a price is paid: by a link the person opens, or outside Adminium with the studio's own record of it. */
export type Pays = { by: "link" } | { by: HandWay; receipt: string };
export interface DeskBooking {
  session: string;
  person: string;
  payer?: string;
  way?: SheetWay["way"];
  id?: string | null;
  spot?: string | null;
  pays?: Pays;
}
export interface Booked {
  booking: string;
  /** The plan's or the pack's name. */
  used: string | null;
  /** The place is held until the link is paid. */
  held: boolean;
  signed: boolean;
}
/** What becomes of somebody on the list if a place frees now. */
export interface Verdict {
  person: string;
  /** Booked with this holding; or passed over, and told; or offered the place to claim. */
  then: "booked" | "passed" | "offered";
  holds: { name: string; left: number | null } | null;
}

/** A pass or an address, read at the desk or on the tablet of one location. */
export type Entry =
  | { ok: true; booking: string; person: { id: string; name: string } | null; first: string; title: string; startsAt: string; spot: string | null; room: string; instructor: string | null; promoted: boolean; used: { name: string; left: number | null } | null; signed: boolean }
  | {
      ok: false;
      why: "none" | "elsewhere" | "early" | "over" | "rules" | "in" | "unknown" | "blocked" | "owes";
      /** Only at the desk, and only for somebody the desk may see; a tablet names nobody. */
      person: { id: string; name: string } | null;
      booking?: string;
      title?: string;
      startsAt?: string;
      place?: string;
      room?: string;
      spot?: string | null;
      /** From when the pass is good, when they came in, or until when booking is paused. */
      at?: string;
      amount?: number;
      /** Whether the rules may be signed here: a child is sent to the desk. */
      sign?: boolean;
    };
/** What a tablet needs to draw itself: its studio and place, whether it is switched on, the rules it may ask to sign. */
export interface Kiosk {
  studio: string;
  place: string;
  on: boolean;
  rules: { version: number; body: string; from: string | null } | null;
}

export type Fate = "made" | "moved" | "changed" | "removed" | "kept" | "refused";
/** What saving a weekly class or a closure would do, a class at a time. */
export interface Preview {
  rows: { id: string | null; what: Fate; startsAt: string | null; from: string | null; because: string | null; byHand: string[]; held: number; title: string | null }[];
  counts: Record<Fate, number> & { held: number };
  /** Classes at locations the caller may not read. */
  elsewhere: number;
}

/** What Adminium's member desk says of one membership, and what this person may do with it. */
export type MemberAction = "pause" | "resume" | "cancel" | "undo-cancel" | "change" | "upgrade" | "desk-payment" | "cancel-now" | "move-price" | "end-trial" | "record-cancel";
export interface MemberPanel {
  id: string;
  status: string;
  endsAt: string | null;
  cancelledBy: string | null;
  cancelReceivedAt: string | null;
  pauseFrom: string | null;
  provider: string | null;
  actions: MemberAction[];
  plans: { key: string; name: string; amount: number }[];
  offer: { amount: number; previous: number; from: string; offeredAt: string; acceptedAt: string | null } | null;
  /** Asks to end it for a serious reason: that one waits, never why. */
  waiting: boolean;
  /** What ending it today could give back of the period running now; null when nothing, or when this person may not. */
  unused: number | null;
}
export type MemberActionInput =
  | { action: "pause" | "resume" | "cancel" | "undo-cancel" }
  | { action: "change"; plan: string }
  | { action: "cancel-now"; refund: string | null }
  | { action: "move-price" }
  | { action: "record-cancel"; receivedAt: string; kind: "ordinary" | "serious"; reason: string | null; endsOn: string | null };
/** A request to end a membership for a serious reason: the owner's alone. */
export interface SeriousRequest {
  id: string;
  /** The app's membership row. */
  member: string;
  receivedAt: string;
  wishedOn: string | null;
  /** Where the membership ends if the reason is refused. */
  fallbackAt: string | null;
  reason: string | null;
  viaPage: boolean;
  state: "open" | "accepted" | "refused";
  currency: string | null;
}
export interface PriceAnswers {
  plan: string;
  from: number;
  to: number;
  on: string;
  askedAt: string;
  answers: { member: string; person: string; answer: "accepted" | "waiting" | "kept"; askedAt: string }[];
}

/** A holding somebody has that no table of this app says: a pack and what is left on it. */
export interface HeldPack {
  id: string;
  name: string;
  /** Null: not known here. */
  left: number | null;
  of: number;
  until: string | null;
  holder: string;
  forPerson: string | null;
}

/** Somebody's sign-in in Adminium, as the owner reads it. */
export interface SignIn {
  id: string;
  name: string;
  email: string;
  /** The roles of this app they hold; the owner's own sign-in says so too. */
  roles: StaffRole[];
  /** They have signed in, with the second factor their role needs. */
  ready: boolean;
  /** One of the made-up studio's: nobody can sign in as them. */
  sample: boolean;
}

export interface DeskDoors {
  /** Who signs in with a role of this app. Null: this person may not read it. */
  signIns(): Promise<SignIn[] | null>;
  open(door: StaffDoorId): boolean;
  sheet(session: string, who: Who, payer?: string): Promise<DeskSheet>;
  book(ask: DeskBooking): Promise<Booked>;
  giveUp(ask: { session: string; person: string; excused?: boolean }): Promise<{ late: boolean; gaveBack: boolean }>;
  moveSpot(ask: { session: string; person: string; spot: string }): Promise<void>;
  /** By the row of the list. */
  verdicts(session: string): Promise<Map<string, Verdict>>;
  /** Somebody of the whole studio by their exact address. */
  find(exact: string): Promise<{ id: string; name: string; home: string | null } | null>;
  look(text: string, place: string): Promise<Entry>;
  letIn(booking: string): Promise<void>;
  signRules(booking: string, name: string): Promise<void>;
  kiosk(): Promise<Kiosk>;
  previewSlot(values: Row, id: string | null): Promise<Preview>;
  previewClosure(values: Row, id: string | null): Promise<Preview>;
  holidays(): Promise<{ calendar: string; days: { id: string | null; day: string; name: string }[] }>;
  /** `why`: an intro offer sold to somebody who is not new; refused as `newcomers-only` without it. */
  prepare(ask: { person: string; pack: string; place?: string | null; why?: string }): Promise<{ sentTo: string }>;
  packs(people: readonly string[]): Promise<HeldPack[]>;
  /** The last class each person came to; a person who never came is not in it. */
  lastVisits(): Promise<Map<string, string>>;
  health(person: string, session: string | null): Promise<{ lines: { question: string; answer: string }[]; confirmedOn: string; givenBy: string | null }>;
  /** Whose health answers the caller may open now: an instructor those of their next classes, the owner everybody's, no one else any. */
  shares(session: string | null): Promise<string[]>;
  panel(membership: string): Promise<MemberPanel | null>;
  act(id: string, input: MemberActionInput): Promise<void>;
  requests(): Promise<SeriousRequest[]>;
  /** How many requests wait for the owner at the caller's locations: the number alone. Null when Adminium does not tell this person. */
  waitingRequests(): Promise<number | null>;
  decide(id: string, decision: { accept: true; end: "now" | "asked" } | { accept: false; note: string }): Promise<void>;
  proof(request: string): Promise<{ name: string | null; at: string | null; closesAt: string; open: () => Promise<Blob> } | null>;
  priceChanges(): Promise<PriceAnswers[]>;
  /** Whether money can be taken online, and which services are connected. */
  payments(): Promise<{ on: boolean; online: boolean; services: string[] }>;
  sample(): Promise<{ loaded: boolean }>;
  setSample(on: boolean): Promise<void>;
  signOut(): Promise<void>;
}
