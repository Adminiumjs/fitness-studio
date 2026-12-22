/** Every table the manifest asks Adminium to make. Each group is its own module under `tables/`. */
import { BELONGS } from "./belongs.ts";
import type { Table } from "./columns.ts";
import { STATES } from "./states.ts";
import { BOOKING_TABLES } from "./tables/bookings.ts";
import { MEMBERSHIP_TABLES } from "./tables/memberships.ts";
import { MONEY_TABLES } from "./tables/money.ts";
import { PEOPLE_TABLES } from "./tables/people.ts";
import { SPECIAL_TABLES } from "./tables/special.ts";
import { STUDIO_TABLES } from "./tables/studio.ts";
import { TIMETABLE_TABLES } from "./tables/timetable.ts";

export type { Column, Table } from "./columns.ts";

const ALL: Table[] = [...STUDIO_TABLES, ...PEOPLE_TABLES, ...TIMETABLE_TABLES, ...MEMBERSHIP_TABLES, ...BOOKING_TABLES, ...MONEY_TABLES, ...SPECIAL_TABLES];

/** Every table, with its life (`states.ts`) and whose its rows are (`belongs.ts`) where it has them. */
export const TABLES: Table[] = ALL.map((t) => ({
  ...t,
  ...(STATES[t.ref] === undefined ? {} : { states: STATES[t.ref] }),
  ...(BELONGS[t.ref] === undefined ? {} : { belongs: BELONGS[t.ref] }),
}));
