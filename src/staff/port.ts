/**
 * What a staff screen reads and writes, in one port: the signed-in person and what they may do, and the rows of the app's
 * tables by their short names. `live.ts` is Adminium's own session, under that person's rights; `sample.ts` is the made-up
 * studio in memory. A screen never knows which, and never checks a right by the name of a role where `can` answers it.
 */
import type { TableAction } from "@adminiumjs/app-kit/staff";

import type { Row } from "../data/rows.ts";
import type { DeskDoors } from "./desk.ts";

export type { Row, TableAction };
export type StaffRole = "owner" | "manager" | "desk" | "instructor" | "kiosk";

export interface StaffMe {
  /** The person's id in Adminium. */
  id: string | null;
  name: string;
  email: string;
  /** Their role in this app, or null when they hold none of it. */
  role: StaffRole | null;
  can: (table: string, action: TableAction) => boolean;
  /** Their role needs a second factor and they have none yet: until then it opens nothing. */
  secondFactorNeeded: boolean;
}

export interface RowsQuery {
  /** Every condition holds. */
  where?: { column: string; op: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "in"; value: unknown }[];
}

export interface StaffPort {
  readonly source: "sample" | "live";
  me(): StaffMe;
  /** Now by the studio's server, in milliseconds. */
  now(): number;
  zone(): string;
  currency(): string;
  /** The add-ons attached and switched on, by key: their tables are read as `<key>/<table>` (`earnings/lines`). */
  addOns(): readonly string[];
  /** The rows of a table this person may read, every page of them: narrow a long one (`sessions`, `bookings`) with `where`. */
  rows(table: string, query?: RowsQuery): Promise<Row[]>;
  create(table: string, values: Row): Promise<Row>;
  update(table: string, id: string, patch: Row): Promise<Row>;
  remove(table: string, id: string): Promise<void>;
  /** What rows alone do not do: booking, passes, previews, Adminium's own member desk. */
  readonly desk: DeskDoors;
}
