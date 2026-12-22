/** The names a skin links by, and the page each opens: a skin never holds an address, so it links only where the page lets it. */
import { hrefOf } from "../app/address.ts";
import { go } from "../state/app.ts";
import type { MemberView } from "../surface-nav.ts";

const ROUTES: Readonly<Record<string, readonly [MemberView, string | null]>> = {
  timetable: ["timetable", null],
  "class-types": ["types", null],
  prices: ["prices", null],
  "sign-in": ["signin", null],
  classes: ["classes", null],
  pass: ["pass", null],
  membership: ["membership", null],
  account: ["account", null],
  help: ["help", null],
  cancel: ["cancel", null],
  withdraw: ["withdraw", null],
  "legal-notice": ["legal", "notice"],
  privacy: ["legal", "privacy"],
  terms: ["legal", "terms"],
  withdrawal: ["legal", "withdrawal"],
  accessibility: ["legal", "accessibility"],
};
export const ROUTE_IDS = Object.keys(ROUTES);
/** The address of a route, or null for one the page doesn't know: its words are then drawn with no link. */
export const hrefOfRoute = (route: string): string | null => (Object.hasOwn(ROUTES, route) ? hrefOf(...ROUTES[route]!) : null);
export const followRoute = (route: string): void => {
  if (Object.hasOwn(ROUTES, route)) go(...ROUTES[route]!);
};
