/** The staff menu, cut by role: a manager has no settings, a front desk no timetable or reports, an instructor their own three. */
import type { IconName } from "../components/icons.ts";
import type { MessageKey } from "../i18n/en.ts";
import type { StaffView } from "../surface-nav.ts";
import type { StaffRole } from "./port.ts";

export interface StaffItem {
  view: StaffView;
  label: MessageKey;
  icon: IconName;
}
const ITEMS = {
  today: { view: "today", label: "staffnav.today", icon: "house" },
  sessions: { view: "sessions", label: "staffnav.sessions", icon: "calendar-range" },
  checkin: { view: "checkin", label: "staffnav.checkin", icon: "scan-line" },
  schedule: { view: "schedule", label: "staffnav.timetable", icon: "calendar-days" },
  members: { view: "members", label: "staffnav.members", icon: "users-round" },
  pricelist: { view: "pricelist", label: "staffnav.prices", icon: "tag" },
  instructors: { view: "instructors", label: "staffnav.instructors", icon: "id-card" },
  reports: { view: "reports", label: "staffnav.reports", icon: "chart-column" },
  settings: { view: "settings", label: "staffnav.settings", icon: "settings" },
  mysessions: { view: "mysessions", label: "staffnav.mysessions", icon: "calendar-range" },
  mypay: { view: "mypay", label: "staffnav.mypay", icon: "hand-coins" },
} as const satisfies Record<string, StaffItem>;

export const ROLE_MENU: Record<StaffRole, readonly StaffItem[]> = {
  owner: [ITEMS.today, ITEMS.sessions, ITEMS.checkin, ITEMS.schedule, ITEMS.members, ITEMS.pricelist, ITEMS.instructors, ITEMS.reports, ITEMS.settings],
  manager: [ITEMS.today, ITEMS.sessions, ITEMS.checkin, ITEMS.schedule, ITEMS.members, ITEMS.pricelist, ITEMS.instructors, ITEMS.reports],
  desk: [ITEMS.today, ITEMS.sessions, ITEMS.checkin, ITEMS.members, ITEMS.pricelist],
  instructor: [ITEMS.today, ITEMS.mysessions, ITEMS.mypay],
  kiosk: [ITEMS.checkin],
};

/** The menu item a screen reached from another one sits under. */
export const PARENT: Partial<Record<StaffView, StaffView>> = { session: "sessions", member: "members", setup: "settings" };
const parentOf = (role: StaffRole, view: StaffView): StaffView => (role === "instructor" && view === "session" ? "mysessions" : view === "places" ? (role === "owner" ? "settings" : "schedule") : (PARENT[view] ?? view));
/** The item of this role's menu a screen stands under. */
export const underOf = (role: StaffRole | null, view: StaffView): StaffView => (role === null ? view : parentOf(role, view));
export const mayOpen = (role: StaffRole, view: StaffView): boolean => ROLE_MENU[role].some((i) => i.view === parentOf(role, view));
