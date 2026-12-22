/**
 * What this app needs that no Adminium can run yet. A word Adminium does not know stays out of `manifest.json` until the
 * release that carries it, so nothing here pretends to be kept. Nothing waits now.
 */
export interface Pending {
  id: string;
  /** What is missing, in one line. */
  what: string;
  /** What the app does until then. */
  untilThen: string;
}

export const PENDING: Pending[] = [];
