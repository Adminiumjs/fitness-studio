/**
 * The doors of Adminium the member side stands on, by name, and whether a live install has each.
 *
 * A door that waits names its entry of `src/manifest/pending.ts`, where the reason is; `doors.test.ts` holds the two
 * together. When Adminium has it, its line here loses `waits`, its methods in `live.ts` are written, and the `todo` test
 * that names it becomes one. Until then a live page leaves the part out and says how to reach the studio instead: a
 * booking, a payment or a pause that did not happen is never shown as one that did.
 */
export const DOORS = {
  /** Ask whether and with what a person may book, book, ask what a cancel costs, cancel. */
  book: {},
  /** Say while cancelling late that there is a reason to show: the studio may then let the fee go. */
  excuse: {},
  /** Join and leave a waiting list, and take a place it offers. */
  list: { waits: "list" },
  /** The code of one's own booking, from an hour before the class. */
  pass: {},
  /** Sign the house rules on the page, for oneself or a child. */
  sign: {},
  /** A private calendar address with one's own classes. */
  feed: {},
  /** Buy a pack or a single class, and open a purchase the desk prepared. */
  sell: {},
  /** An intro offer bought on the page: only by somebody who never came or bought before. */
  intro: { waits: "intro" },
  /** Join a plan so that it starts on day 15 unless an early start was asked for. */
  join: {},
  /** Ask for a pause and pay its fee. */
  pause: {},
  /** A membership or a pack for a child, paid by their guardian; a guardian's own view of a child. */
  child: {},
  /** Add a child, invite a teenager to a sign-in of their own, invite a second guardian. */
  family: {},
  /** Health answers, given with their own consent and deleted with it. */
  health: {},
  /** The page a proof for a serious reason is sent on. */
  proof: {},
  /** The date of birth, given once where it is first needed. */
  age: {},
} as const satisfies Record<string, { waits?: string }>;

export type DoorId = keyof typeof DOORS;
export const DOOR_IDS = Object.keys(DOORS) as DoorId[];
/** Whether a live install has the door. */
export const isLive = (door: DoorId): boolean => (DOORS[door] as { waits?: string }).waits === undefined;
