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
  { id: "notes-go", what: "Rows of an app that go by themselves after a time: staff's notes, 30 days after somebody's last membership or pack", untilThen: "The studio deletes them by hand; no e-mail promises more" },
];
