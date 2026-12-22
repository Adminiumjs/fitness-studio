/**
 * What this app needs that no Adminium can run yet. A word Adminium does not know stays out of `manifest.json` until the
 * release that carries it, so nothing here pretends to be kept.
 */
export interface Pending {
  id: string;
  /** What is missing, in one line. */
  what: string;
  /** What the app does until then. */
  untilThen: string;
}

export const PENDING: Pending[] = [
  { id: "list", what: "The waiting list that moves on by itself", untilThen: "Staff book the next person" },
  { id: "intro", what: "An intro offer sold on the page only to a person with no earlier booking or purchase", untilThen: "The page shows the offer and sells it to nobody; the desk sells it" },
];
