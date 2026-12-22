/**
 * The app's screens as data: the one list the builds and the pages read. The kit keeps the address in step with it, and
 * a staff build writes it down for Adminium's sidebar. Each side adds its own rows and never moves the other's.
 *
 * Icons are lucide names: the Vite config reads this module, so nothing here may touch the page.
 */
import type { SurfaceNavEntry, SurfaceParamEntry } from "@adminiumjs/app-kit/url";

import type { MessageKey } from "./i18n/en.ts";

/** The `/apps/<key>/` part of an address: the manifest's key. */
export const APP_KEY = "fitness";
export const APP_LABEL_KEY: MessageKey = "app.name";

export type MemberView =
  | "timetable" | "types" | "type" | "prices" | "signin" | "classes" | "pass" | "membership" | "account" | "family"
  | "join" | "claim" | "cancel" | "withdraw" | "proof" | "legal" | "help";
export type StaffView =
  | "today" | "sessions" | "session" | "checkin" | "schedule" | "places" | "members" | "member" | "pricelist" | "instructors" | "reports" | "settings" | "setup"
  | "mysessions" | "mypay";
export type View = MemberView | StaffView;

type Entry = SurfaceNavEntry<View> & { labelKey: MessageKey };

export const SURFACE_NAV = [
  // ── the member side: the timetable takes the empty path, so a studio's own domain opens on it ──
  { id: "timetable", path: "", view: "timetable", side: "customer", labelKey: "nav.timetable" },
  { id: "types", path: "class-types", view: "types", side: "customer", labelKey: "nav.types" },
  { id: "prices", path: "prices", view: "prices", side: "customer", labelKey: "nav.prices" },
  { id: "signin", path: "sign-in", view: "signin", side: "customer", labelKey: "nav.signIn" },
  // Adminium's sign-in link lands at `<side>/c#<token>`.
  { id: "signin-link", path: "c", view: "signin", side: "customer", labelKey: "nav.signIn" },
  { id: "classes", path: "classes", view: "classes", side: "customer", labelKey: "nav.classes" },
  { id: "pass", path: "pass", view: "pass", side: "customer", labelKey: "nav.pass" },
  { id: "membership", path: "membership", view: "membership", side: "customer", labelKey: "nav.membership" },
  { id: "account", path: "account", view: "account", side: "customer", labelKey: "nav.account" },
  { id: "family", path: "account/family", view: "family", side: "customer", labelKey: "family.title" },
  { id: "cancel", path: "cancel", view: "cancel", side: "customer", labelKey: "legal.cancel" },
  { id: "withdraw", path: "withdraw", view: "withdraw", side: "customer", labelKey: "withdraw.title" },
  { id: "help", path: "help", view: "help", side: "customer", labelKey: "help.title" },
  // ── the staff side: a row is offered in Adminium's sidebar to whoever holds its `requires` ──
  { id: "today", path: "today", view: "today", side: "staff", icon: "house", labelKey: "staffnav.today" },
  { id: "sessions", path: "sessions", view: "sessions", side: "staff", icon: "calendar-range", labelKey: "staffnav.sessions", requires: "table:@bookings:create" },
  { id: "checkin", path: "check-in", view: "checkin", side: "staff", icon: "scan-line", labelKey: "staffnav.checkin", requires: "table:@bookings:create" },
  { id: "schedule", path: "timetable", view: "schedule", side: "staff", icon: "calendar-days", labelKey: "staffnav.timetable", requires: "table:@timetable_slots:create" },
  { id: "members", path: "members", view: "members", side: "staff", icon: "users-round", labelKey: "staffnav.members", requires: "table:@people:create" },
  { id: "pricelist", path: "prices", view: "pricelist", side: "staff", icon: "tag", labelKey: "staffnav.prices", requires: "table:@orders:create" },
  { id: "instructors", path: "instructors", view: "instructors", side: "staff", icon: "id-card", labelKey: "staffnav.instructors", requires: "table:@timetable_slots:create" },
  { id: "reports", path: "reports", view: "reports", side: "staff", icon: "chart-column", labelKey: "staffnav.reports", requires: "table:@timetable_slots:create" },
  { id: "settings", path: "settings", view: "settings", side: "staff", icon: "settings", labelKey: "staffnav.settings", requires: "table:@settings:update" },
  { id: "setup", path: "set-up", view: "setup", side: "staff", icon: "rocket", labelKey: "firstrun.title", requires: "table:@settings:update" },
  { id: "places", path: "locations", view: "places", side: "staff", icon: "building-2", labelKey: "places.title", requires: "table:@rooms:create" },
  { id: "mysessions", path: "my-sessions", view: "mysessions", side: "staff", icon: "calendar-range", labelKey: "staffnav.mysessions" },
  { id: "mypay", path: "my-pay", view: "mypay", side: "staff", icon: "hand-coins", labelKey: "staffnav.mypay" },
] as const satisfies readonly Entry[];

/** A row's id, or a short code, as it stands in an address. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The lists of the member page that have an address of their own; any other word there is somebody's record. */
const MEMBER_LISTS = /^(lapsed|blocked|scheduled|owes|requests|withdrawals)$/;

/** The screens an address with one more part reaches; never in a menu. */
export const SURFACE_PARAMS = [
  { id: "type", path: "class-types", view: "type", side: "customer", rest: ID },
  // `join/p-<plan>`, `join/k-<pack>`, and what the desk prepared: `join/l-<link>`.
  { id: "join", path: "join", view: "join", side: "customer", rest: ID },
  { id: "claim", path: "claim", view: "claim", side: "customer", rest: ID },
  { id: "proof", path: "proof", view: "proof", side: "customer", rest: ID },
  { id: "legal", path: "legal", view: "legal", side: "customer", rest: ID },
  { id: "places-tab", path: "locations", view: "places", side: "staff", rest: /^(kinds|spots)$/ },
  { id: "members-list", path: "members", view: "members", side: "staff", rest: MEMBER_LISTS },
  { id: "member", path: "members", view: "member", side: "staff", rest: /^(?!(?:lapsed|blocked|scheduled|owes|requests|withdrawals)$)[A-Za-z0-9_-]{1,64}$/ },
  { id: "pay-tab", path: "instructors", view: "instructors", side: "staff", rest: /^(lines|statements)$/ },
  { id: "setup-step", path: "set-up", view: "setup", side: "staff", rest: /^[1-8]$/ },
  { id: "newprice", path: "prices", view: "pricelist", side: "staff", rest: ID },
  { id: "session", path: "sessions", view: "session", side: "staff", rest: ID },
] as const satisfies readonly SurfaceParamEntry<View>[];
