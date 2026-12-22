/**
 * The staff screens there are, by view; each is a chunk of its own. A menu item with no screen here is left out of the
 * menu. To add one: write `src/screens/staff/<Name>.tsx` with a default export that takes `ScreenProps`, name it here, and
 * give it its address in `src/surface-nav.ts` (a menu row, or `SURFACE_PARAMS` when an id follows).
 */
import { lazy, type ComponentType } from "react";

import type { StaffPort } from "../staff/port.ts";
import type { StaffView } from "../surface-nav.ts";

export interface ScreenProps {
  port: StaffPort;
  /** The screen's own part of the address, or null. */
  rest: string | null;
}
export const STAFF_SCREENS: Partial<Record<StaffView, ComponentType<ScreenProps>>> = {
  today: lazy(() => import("../screens/staff/Today.tsx")),
  sessions: lazy(() => import("../screens/staff/Sessions.tsx")),
  mysessions: lazy(() => import("../screens/staff/Sessions.tsx")),
  checkin: lazy(() => import("../screens/staff/CheckIn.tsx")),
  schedule: lazy(() => import("../screens/staff/Timetable.tsx")),
  places: lazy(() => import("../screens/staff/Places.tsx")),
  members: lazy(() => import("../screens/staff/Members.tsx")),
  member: lazy(() => import("../screens/staff/Member.tsx")),
  pricelist: lazy(() => import("../screens/staff/Prices.tsx")),
  instructors: lazy(() => import("../screens/staff/Instructors.tsx")),
  mypay: lazy(() => import("../screens/staff/MyPay.tsx")),
  reports: lazy(() => import("../screens/staff/Reports.tsx")),
  settings: lazy(() => import("../screens/staff/Settings.tsx")),
  setup: lazy(() => import("../screens/staff/SetUp.tsx")),
  session: lazy(() => import("../screens/staff/Session.tsx")),
};
