/**
 * The made-up studio for the staff screens, in memory, for as long as the page is open. It keeps the rights of the
 * manifest's roles: the tables and columns a role may not read are not there, and a manager or a front desk finds the
 * rows of their own locations, an instructor those of their own classes. Adminium does the judging on a live install.
 */
import { ROLES } from "../manifest/roles.ts";
import { num, str, type Row } from "../data/rows.ts";
import { wireRows } from "../data/sample-rows.ts";
import { SAMPLE_MOMENT, SAMPLE_ZONE } from "../data/sample.ts";
import { instantIn } from "../i18n/format.ts";
import studio from "../data/studio.json" with { type: "json" };
import type { StaffDoorId } from "./desk.ts";
import { Keeper, SaveRefused } from "./keep.ts";
import type { RowsQuery, StaffMe, StaffPort, StaffRole, TableAction } from "./port.ts";
import { earningsRows } from "./sampleEarnings.ts";
import { heldPacks, sampleDesk, type HeldPacks } from "./sampleDesk.ts";

interface Role { key: string; permissions: string[]; limits?: Record<string, { readable?: string[]; writable?: string[]; writableValues?: Record<string, string[]>; rows?: Record<string, unknown> }> }
const PEOPLE = studio.staff as { id: string; name: string; role: string; locations: string[] | "all" }[];
export const SAMPLE_STAFF = PEOPLE.map((p) => ({ id: p.id, name: p.name, role: p.role as StaffRole }));

const matches = (row: Row, query: RowsQuery): boolean =>
  (query.where ?? []).every(({ column, op, value }) => {
    const v = row[column] ?? null;
    if (op === "in") return (value as unknown[]).map(String).includes(String(v));
    if (op === "eq") return v === value || String(v) === String(value);
    if (op === "neq") return String(v) !== String(value);
    if (v === null) return false;
    const [a, b] = typeof v === "number" ? [v, Number(value)] : [String(v), String(value)];
    return op === "gt" ? a > b : op === "gte" ? a >= b : op === "lt" ? a < b : a <= b;
  });

/** What the app's tables hold once Adminium can keep it, and a withdrawal somebody sent without signing in. */
function ahead(tables: Map<string, Row[]>): void {
  for (const i of tables.get("instructors")!) Object.assign(i, { second_factor: true, ...(str(i["payee_code"]) === null ? {} : { payee_id: i["id"] }) });
  if ((tables.get("withdrawal_notices") ?? []).length === 0) tables.set("withdrawal_notices", [{ id: "wn1", number: "W-2026-0001", name: "Kira Dittmer", order_ref: "The intro offer I bought last week", scope: "all", which: null, email: "kira.dittmer@example.com", language: "en-US", received_at: instantIn("2026-10-14", "20:12", SAMPLE_ZONE), order_id: null, checked: false, checked_at: null, checked_by: null, staff_note: null }]);
}
/** A save of these moves the classes made from them. */
const FOLLOWED = ["timetable_slots", "closures", "settings", "locations", "class_types", "instructors", "pay_rules"];
/** What somebody changes on one class stays as they left it. */
const handsOf = (patch: Row, before: Row): Row => ({
  ...("starts_at" in patch && patch["starts_at"] !== before["starts_at"] ? { time_by_hand: true } : {}),
  ...("room_id" in patch && patch["room_id"] !== before["room_id"] ? { room_by_hand: true } : {}),
  ...("places" in patch && patch["places"] !== before["places"] ? { places_by_hand: true } : {}),
});

/** One studio several people's screens are open on: what one of them does, the others find. */
export interface SharedStudio extends HeldPacks { tables: Map<string, Row[]>; made: { n: number } }
export function openStudio(): SharedStudio {
  const tables = wireRows();
  ahead(tables);
  return { tables, made: { n: 0 }, ...heldPacks() };
}

/** How a test or a look opens the sample: at which moment, with which doors shut, before the second factor is set up. */
export interface SampleOptions {
  now?: number;
  /** A clock that moves, instead of one moment. */
  clock?: () => number;
  /** A studio others are open on too; without one, a studio of this page's own. */
  studio?: SharedStudio;
  without?: readonly StaffDoorId[];
  secondFactorNeeded?: boolean;
  /** Every read fails, as when Adminium can't be reached. */
  offline?: boolean | "busy" | "refused";
  /** Changes to the rows before anybody reads them. */
  prepare?: (tables: Map<string, Row[]>) => void;
}

export function sampleStaff(as = "katrin", options: SampleOptions = {}): StaffPort {
  const now = options.clock ?? (() => options.now ?? SAMPLE_MOMENT);
  const shared = options.studio ?? openStudio();
  const who = PEOPLE.find((p) => p.id === as) ?? PEOPLE[0]!;
  const role = (ROLES as unknown as Role[]).find((r) => r.key === who.role);
  const tables = shared.tables;
  options.prepare?.(tables);
  const keep = new Keeper(tables, now, who.name, shared.made);
  const can = (table: string, action: TableAction) => {
    if (!table.includes("/")) return role === undefined || role.permissions.includes(`table:@${table}:${action}`);
    // Earnings' lines, statements and payouts: the owner's all, a manager's the lines of their instructors, an instructor's their own.
    return action === "read" && table.startsWith("earnings/") && (who.role === "owner" || who.role === "instructor" || (who.role === "manager" && table === "earnings/lines"));
  };
  const me: StaffMe = { id: who.id, name: who.name, email: `${who.id}@example.com`, role: who.role as StaffRole, can, secondFactorNeeded: options.secondFactorNeeded ?? false };
  const own = (table: string, row: Row): boolean => {
    if (role?.limits?.[table]?.rows?.["read"] === undefined) return true;
    const sessions = () => (tables.get("sessions") ?? []).filter((s) => s["instructor_id"] === who.id).map((s) => s["id"]);
    if (who.role === "instructor") {
      if (table === "sessions") return row["instructor_id"] === who.id;
      if (table === "people") return (tables.get("bookings") ?? []).some((b) => b["person_id"] === row["id"] && sessions().includes(b["session_id"]));
      if (table === "pay_rules") return (tables.get("instructors") ?? []).some((i) => i["id"] === who.id && i["pay_rule_id"] === row["id"]);
      return sessions().includes(row["session_id"]);
    }
    const mine = who.locations === "all" ? null : who.locations;
    if (mine === null) return true;
    const at = row["location_id"] ?? row["counts_for"] ?? row["home_location_id"];
    if (table === "people") return mine.includes(String(at)) || (tables.get("bookings") ?? []).some((b) => b["person_id"] === row["id"] && mine.includes(String(b["location_id"]))) || (tables.get("waiting_list") ?? []).some((w) => w["person_id"] === row["id"] && mine.includes(String(w["location_id"])));
    return at === undefined || at === null || mine.includes(String(at));
  };
  const seen = (table: string, row: Row): Row => {
    const readable = role?.limits?.[table]?.readable;
    return readable === undefined ? { ...row } : Object.fromEntries(Object.entries(row).filter(([k]) => k === "id" || readable.includes(k)));
  };
  const need = (table: string, action: TableAction): Row[] => {
    if (options.offline === "busy") throw Object.assign(new Error("Too many requests"), { status: 429 });
    if (options.offline === "refused") throw Object.assign(new Error("You do not have access to this table."), { status: 403, code: "TABLE_FORBIDDEN" });
    if (options.offline === true) throw new TypeError("Failed to fetch");
    if (!can(table, action)) throw new SaveRefused("FORBIDDEN", { table, action });
    return keep.list(table);
  };
  /** Adminium's own guard: nobody makes a guardian's link active for them. */
  const linked = (table: string, after: Row) => {
    if (table === "guardian_links" && after["state"] === "active" && str(after["guardian_proved_at"]) === null) throw new SaveRefused("FORBIDDEN", { table });
  };
  /** A column this role may not change is refused, as Adminium refuses it. */
  const writable = (table: string, patch: Row) => {
    const limits = role?.limits?.[table];
    for (const [column, v] of Object.entries(patch)) {
      // Comes with the word for the timetable (`preview` in `STAFF_DOORS`): the day a change of a weekly class holds from.
      if (table === "timetable_slots" && column === "changes_from") continue;
      if (limits?.writable !== undefined && !limits.writable.includes(column)) throw new SaveRefused("FORBIDDEN_COLUMN", { table, column });
      if (limits?.writableValues?.[column] !== undefined && !limits.writableValues[column].includes(String(v))) throw new SaveRefused("FORBIDDEN_VALUE", { table, column });
    }
  };
  const world = sampleDesk(keep, now, { held: shared, role: who.role, places: who.locations === "all" ? null : who.locations, who: who.id, ...(options.without === undefined ? {} : { without: options.without }) });
  return {
    source: "sample",
    me: () => me,
    now,
    zone: () => SAMPLE_ZONE,
    currency: () => "EUR",
    addOns: () => ["earnings", "offers", "forms", "holiday-calendars", "payments-stripe", "payments-paypal", "payments-gocardless"],
    rows: async (table, query = {}) => {
      if (table.startsWith("earnings/")) {
        need(table, "read");
        const place = who.role === "manager" ? (tables.get("instructor_locations") ?? []).filter((r) => (who.locations as string[]).includes(String(r["location_id"]))).map((r) => String(r["instructor_id"])) : null;
        return earningsRows(keep, table.slice("earnings/".length)).filter((r) => (who.role === "instructor" ? r["payee_id"] === who.id : place === null || place.includes(String(r["payee_id"])))).filter((r) => matches(r, query));
      }
      return need(table, "read").filter((r) => own(table, r) && matches(r, query)).map((r) => seen(table, r));
    },
    create: async (table, values) => {
      need(table, "create");
      if (Object.keys(values).length === 0) throw new SaveRefused("VALIDATION_FAILED", { table });
      const then = FOLLOWED.includes(table) ? world.follow(table, values, null) : null;
      linked(table, values);
      const row = keep.create(table, values);
      then?.(row);
      return seen(table, row);
    },
    update: async (table, id, patch) => {
      if (!need(table, "update").some((r) => String(r["id"]) === id && own(table, r))) throw new SaveRefused("NOT_FOUND", { table });
      writable(table, patch);
      linked(table, { ...keep.find(table, id), ...patch });
      const then = FOLLOWED.includes(table) ? world.follow(table, patch, id) : null;
      const row = keep.update(table, id, table === "sessions" ? { ...patch, ...handsOf(patch, keep.find(table, id)!) } : patch, who.role);
      then?.(row);
      // A class called off closes its bookings, whatever became of each.
      if (table === "sessions" && patch["state"] === "cancelled") for (const b of keep.list("bookings").filter((x) => x["session_id"] === id && num(x["stands"]) === 1)) keep.update("bookings", String(b["id"]), { state: "class_cancelled" }, "owner");
      // A fee whose booking no longer charges it is waived by Adminium.
      if (table === "bookings") for (const fee of keep.list("fees").filter((x) => String(x["booking_id"]) === id && num(x["still_charged"]) === 0 && ["waiting", "unpaid"].includes(String(x["state"])))) keep.update("fees", String(fee["id"]), { state: "waived" }, "owner");
      if (table === "strikes") world.marked(row["person_id"]);
      return seen(table, row);
    },
    remove: async (table, id) => {
      if (!need(table, "delete").some((r) => String(r["id"]) === id && own(table, r))) throw new SaveRefused("NOT_FOUND", { table });
      keep.remove(table, id);
    },
    desk: world.desk,
  };
}
