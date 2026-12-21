/**
 * The made-up studio for the staff screens, in memory, for as long as the page is open. It keeps the rights of the
 * manifest's roles: the tables and columns a role may not read are not there, and a manager or a front desk finds the
 * rows of their own locations, an instructor those of their own classes. Adminium does the judging on a live install.
 */
import { ROLES } from "../manifest/roles.ts";
import type { Row } from "../data/rows.ts";
import { wireRows } from "../data/sample-rows.ts";
import { SAMPLE_MOMENT, SAMPLE_ZONE } from "../data/sample.ts";
import studio from "../data/studio.json" with { type: "json" };
import type { RowsQuery, StaffMe, StaffPort, StaffRole, TableAction } from "./port.ts";

interface Role { key: string; permissions: string[]; limits?: Record<string, { readable?: string[]; rows?: Record<string, unknown> }> }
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

export function sampleStaff(as = "katrin", now: number = SAMPLE_MOMENT): StaffPort {
  const who = PEOPLE.find((p) => p.id === as) ?? PEOPLE[0]!;
  const role = (ROLES as unknown as Role[]).find((r) => r.key === who.role);
  const tables = wireRows();
  let made = 0;
  const can = (table: string, action: TableAction) => role === undefined || role.permissions.includes(`table:@${table}:${action}`);
  const me: StaffMe = { id: who.id, name: who.name, email: `${who.id}@example.com`, role: who.role as StaffRole, can, secondFactorNeeded: false };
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
    const at = row["location_id"] ?? row["home_location_id"];
    if (table === "people") return mine.includes(String(at)) || (tables.get("bookings") ?? []).some((b) => b["person_id"] === row["id"] && mine.includes(String(b["location_id"])));
    return at === undefined || at === null || mine.includes(String(at));
  };
  const seen = (table: string, row: Row): Row => {
    const readable = role?.limits?.[table]?.readable;
    return readable === undefined ? { ...row } : Object.fromEntries(Object.entries(row).filter(([k]) => k === "id" || readable.includes(k)));
  };
  const need = (table: string, action: TableAction) => {
    if (!can(table, action)) throw new Error(`${who.name} may not ${action} "${table}"`);
    if (!tables.has(table)) tables.set(table, []);
    return tables.get(table)!;
  };
  return {
    source: "sample",
    me: () => me,
    now: () => now,
    zone: () => SAMPLE_ZONE,
    currency: () => "EUR",
    rows: async (table, query = {}) => need(table, "read").filter((r) => own(table, r) && matches(r, query)).map((r) => seen(table, r)),
    create: async (table, values) => {
      const row = { ...values, id: `new-${String((made += 1))}` };
      need(table, "create").push(row);
      return seen(table, row);
    },
    update: async (table, id, patch) => {
      const row = need(table, "update").find((r) => r["id"] === id && own(table, r));
      if (row === undefined) throw new Error("no such row");
      return seen(table, Object.assign(row, patch));
    },
    remove: async (table, id) => {
      const rows = need(table, "delete");
      rows.splice(rows.findIndex((r) => r["id"] === id && own(table, r)) >>> 0, 1);
    },
  };
}
