/** The staff side's sample keeps the rights of the roles, so a screen built on it asks for nothing Adminium would refuse. */
import { describe, expect, it } from "vitest";

import { PAY_COLUMNS } from "../manifest/roles.ts";
import { mayOpen, ROLE_MENU } from "./nav.ts";
import { roleOf } from "./live.ts";
import { sampleStaff } from "./sample.ts";

describe("the sample studio's staff", () => {
  it("a front desk finds its own location's classes, and no pay on them", async () => {
    const rows = await sampleStaff("mia").rows("sessions");
    expect(new Set(rows.map((r) => r["location_id"]))).toEqual(new Set(["L1"]));
    for (const c of PAY_COLUMNS) expect(rows.some((r) => c in r), c).toBe(false);
    await expect(sampleStaff("mia").rows("pay_rules")).rejects.toThrow();
  });
  it("an instructor finds their own classes and the people in them, without an address", async () => {
    const anna = sampleStaff("anna");
    expect(new Set((await anna.rows("sessions")).map((r) => r["instructor_id"]))).toEqual(new Set(["anna"]));
    expect((await anna.rows("people")).some((r) => "email" in r)).toBe(false);
  });
  it("the owner reads everything", async () => {
    expect((await sampleStaff("katrin").rows("people")).length).toBe(160);
  });
});
describe("the menu", () => {
  it("is cut by role", () => {
    expect(ROLE_MENU.desk.map((i) => i.view)).toEqual(["today", "sessions", "checkin", "members", "pricelist"]);
    expect(mayOpen("desk", "settings")).toBe(false);
    expect(mayOpen("instructor", "session")).toBe(true);
    expect(mayOpen("owner", "setup")).toBe(true);
  });
  it("reads the role from what Adminium says a person holds", () => {
    expect(roleOf(["fitness-desk"], false)).toBe("desk");
    expect(roleOf([], true)).toBe("owner");
    expect(roleOf(["bookings-desk"], false)).toBeNull();
  });
});
