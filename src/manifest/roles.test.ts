/**
 * What the roles promise that no validator can see: a manager and a front desk reach their own locations, an instructor
 * their own classes, nobody but the owner and the instructor reads what a class pays, and nobody deletes money.
 */
import { describe, expect, it } from "vitest";

import { BELONGS } from "./belongs.ts";
import { PAY_COLUMNS, ROLES, SHARED } from "./roles.ts";
import { TABLES } from "./tables.ts";

interface Role { key: string; permissions: string[]; secondFactor?: boolean; screensOnly?: boolean; limits?: Record<string, { rows?: Record<string, { reach: string }>; readable?: string[]; writable?: string[] }> }
const roles = ROLES as unknown as Role[];
const role = (key: string) => roles.find((r) => r.key === key)!;
const held = (r: Role, action: string) => r.permissions.map((p) => new RegExp(`^table:@([a-z_]+):${action}$`).exec(p)?.[1]).filter((t): t is string => t !== undefined);
/** Shared by the studio, and read whole by an instructor too. */
const WHOLE = new Set([...SHARED, "pay_scales", "pay_steps"]);

describe("each role reaches its own rows", () => {
  for (const key of ["manager", "desk", "instructor"]) {
    it(`${key}: everything it reads beyond what the studio shares is its own`, () => {
      const r = role(key);
      for (const t of held(r, "read")) if (!WHOLE.has(t)) expect(r.limits?.[t]?.rows?.["read"]?.reach, t).toBe("own");
    });
    it(`${key}: everything it changes or deletes is its own`, () => {
      const r = role(key);
      for (const action of ["update", "delete"]) for (const t of held(r, action)) expect(r.limits?.[t]?.rows?.[action]?.reach, `${action} ${t}`).toBe("own");
    });
  }
  it("every table so limited says whose its rows are", () => {
    for (const r of roles) for (const [t, limit] of Object.entries(r.limits ?? {})) if (limit.rows !== undefined) expect(BELONGS[t], t).toBeDefined();
  });
});

describe("pay", () => {
  it("a manager and a front desk read no pay rule and no pay column, of a class or of an instructor", () => {
    for (const key of ["manager", "desk"]) {
      const r = role(key);
      for (const t of ["pay_rules", "pay_scales", "pay_steps"]) expect(r.permissions).not.toContain(`table:@${t}:read`);
      for (const c of PAY_COLUMNS) expect(r.limits!["sessions"]!.readable, c).not.toContain(c);
      for (const c of ["payee_id", "payee_code", "pay_rule_id", "employed", "self_billing", "small_trader"]) expect(r.limits!["instructors"]!.readable, c).not.toContain(c);
    }
  });
  it("every column of a class that has to do with pay is on the list", () => {
    const sessions = TABLES.find((t) => t.ref === "sessions")!.columns.map((c) => c.ref);
    expect(sessions.filter((c) => c.startsWith("pay") && c !== "pay_missing").sort()).toEqual([...PAY_COLUMNS].sort());
  });
});

describe("what no role may do", () => {
  it("nobody deletes a payment, an order, a fee, a booking, a signature or a sent e-mail", () => {
    for (const r of roles) for (const t of ["payments", "money_events", "orders", "order_lines", "fees", "owed", "withdrawals", "bookings", "rule_signatures", "outbox", "memberships"]) expect(held(r, "delete"), `${r.key} ${t}`).not.toContain(t);
  });
  it("only the owner changes the settings, the prices, who works where, and how anybody is paid", () => {
    for (const r of roles)
      for (const t of ["settings", "location_staff", "membership_plans", "pack_products", "drop_ins", "instructors", "pay_rules", "pay_scales", "pay_steps", "class_types", "house_rules"])
        for (const action of ["create", "update", "delete"]) expect(held(r, action), `${r.key} ${action} ${t}`).not.toContain(t);
  });
  it("nobody types an order paid or a fee paid: a payment does that", () => {
    for (const key of ["manager", "desk"]) {
      expect(held(role(key), "update")).not.toContain("orders");
      expect((role(key).limits!["fees"] as { writableValues?: unknown }).writableValues).toEqual({ state: ["waived"] });
    }
  });
  it("an instructor books nobody and reads no address", () => {
    const r = role("instructor");
    expect(held(r, "create")).toEqual([]);
    expect(r.permissions.filter((p) => p.endsWith(":read_pii"))).toEqual([]);
    expect(r.limits!["people"]!.readable).not.toContain("email");
    expect(r.limits!["people"]!.readable).not.toContain("born_on");
  });
  it("a tablet reaches its own screen and no table", () => {
    expect(role("kiosk")).toMatchObject({ screensOnly: true, permissions: ["app:@:staff"] });
  });
  it("whoever reaches members or money signs in with a second factor", () => {
    for (const key of ["manager", "desk", "instructor"]) expect(role(key).secondFactor, key).toBe(true);
  });
  it("what a role does not read, it neither writes nor gives a new row", () => {
    for (const r of roles) for (const [t, limit] of Object.entries(r.limits ?? {})) if (limit.readable !== undefined) for (const c of [...(limit.writable ?? []), ...((limit as { creatable?: string[] }).creatable ?? [])]) if (!["came_by"].includes(c)) expect(limit.readable, `${r.key} writes ${t}.${c}`).toContain(c);
  });
  it("what Adminium works out, nobody writes", () => {
    const worked = (table: string, column: string) => Object.keys(TABLES.find((t) => t.ref === table)!.columns.find((c) => c.ref === column)!.rules ?? {}).some((rule) => ["copy", "formula", "rollup", "stamp", "code"].includes(rule));
    for (const r of roles) for (const [t, limit] of Object.entries(r.limits ?? {})) for (const c of limit.writable ?? []) expect(worked(t, c), `${r.key} writes ${t}.${c}`).toBe(false);
  });
});
