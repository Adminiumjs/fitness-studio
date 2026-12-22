// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { payFor } from "../../staff/pay.ts";
import { clean, control, dialog, field, has, press, textOf, type } from "../../testing/render.tsx";
import { openStaff } from "../../testing/staff.tsx";

afterEach(clean);
const PAY = /Payee|€|HL-PAY|Second factor|Pay rule/;

describe("instructors and pay", () => {
  it("shows the owner who teaches what, how each is paid, and who has no pay rule", async () => {
    const { page } = await openStaff("instructors", "katrin");
    for (const words of ["Felix Brenner has no pay rule.", "Classes made without one: 10", "€30.00 + €2.00 a head above 6", "from 1: €30.00 · from 9: €38.00", "employed, paid by payroll", "small trader"]) expect(textOf(page), words).toContain(words);
  });
  it("shows a manager who teaches at their location, and no figure of anybody's rule", async () => {
    const { page } = await openStaff("instructors", "jonas");
    expect(textOf(page)).toContain("Clara Hoffmann");
    expect(textOf(page)).not.toContain("Sophie Martin");
    expect(textOf(page)).not.toMatch(PAY);
    expect(has(page, "Statements")).toBe(false);
  });
  it("shows a manager the pay lines of classes at their location alone", async () => {
    const lines = textOf((await openStaff("instructors", "jonas", { rest: "lines" })).page);
    expect(lines).toContain("classes: 43");
    expect(lines).not.toContain("Winterhude");
    expect(textOf((await openStaff("instructors", "jonas", { rest: "statements" })).page)).not.toContain("HL-SB");
  });
  it("tries a rule before it is saved, and gives somebody who shares one a rule of their own", async () => {
    const { page, port } = await openStaff("instructors", "katrin");
    await press(control(page, "Pay rule of Anna Petersen"));
    expect(textOf(dialog())).toContain("12 people → €42.00");
    await type(field(dialog(), "Try it: people in class"), "5");
    expect(textOf(dialog())).toContain("5 people → €30.00");
    await press(control(dialog(), "Cancel"));
    await press(control(page, "Pay rule of Kenji Watanabe"));
    await type(field(dialog(), "A class"), "38");
    await press(control(dialog(), "Save"));
    const rule = async (id: string) => { const [who] = await port.rows("instructors", { where: [{ column: "id", op: "eq", value: id }] }); return (await port.rows("pay_rules", { where: [{ column: "id", op: "eq", value: who!["pay_rule_id"] }] }))[0]!["base"]; };
    expect(await rule("kenji")).toBe(38);
    expect(await rule("tobias")).toBe(35);
  });
  it("sets a missing rule, and says what becomes of classes already made", async () => {
    const { page, port } = await openStaff("instructors", "katrin");
    await press(control(page, "Pay rule of Felix"));
    await press(field(dialog(), "The same sum for every class"));
    await type(field(dialog(), "A class"), "35");
    await type(field(dialog(), "Payee in Earnings"), "HL-PAY-08");
    await press(control(dialog(), "Save"));
    expect(textOf(page)).not.toContain("Felix Brenner has no pay rule.");
    expect((await port.rows("sessions", { where: [{ column: "instructor_id", op: "eq", value: "felix" }] })).filter((s) => s["pay_missing"] === 1)).toEqual([]);
    const old = await openStaff("instructors", "katrin", { without: ["preview"], prepare: (t) => { t.get("instructors")!.find((i) => i["id"] === "felix")!["pay_rule_id"] = t.get("pay_rules")![0]!["id"]; } });
    expect(textOf(old.page)).toContain("Classes made before their instructor had a pay rule: 10.");
  });
  it("adds an instructor", async () => {
    const { page, port } = await openStaff("instructors", "katrin");
    await press(control(page, "Add an instructor"));
    await type(field(dialog(), "Name"), "Ada Example");
    await press(field(dialog(), "Yin Yoga"));
    await press(field(dialog(), "Ottensen"));
    await press(control(dialog(), "Save"));
    const [who] = await port.rows("instructors", { where: [{ column: "name", op: "eq", value: "Ada Example" }] });
    expect(await port.rows("instructor_locations", { where: [{ column: "instructor_id", op: "eq", value: who!["id"] }] })).toHaveLength(1);
    expect(textOf(page)).toContain("Ada Example has no pay rule.");
  });
});

describe("an instructor's own pay", () => {
  it("is their own lines, rule and statements, and nobody else's", async () => {
    const { page } = await openStaff("mypay", "anna");
    for (const words of ["€430.00", "€30.00 + €2.00 a head above 6", "HL-SB-2026-09-01"]) expect(textOf(page), words).toContain(words);
    expect(textOf(page)).not.toMatch(/HL-SB-2026-09-0[2-9]|Ole Jensen/);
  });
  it("never opens the list of everybody's", async () => {
    expect(textOf((await openStaff("instructors", "anna")).page)).not.toContain("Kenji");
  });
});

it("pays by a base with a sum a head, a bonus, or a step", () => {
  const rule = { basis: "base", base: 30, per_head: 2, above: 6, bonus: 10, bonus_from: 12 };
  expect([0, 6, 7, 11, 12].map((n) => payFor(rule, [], n))).toEqual([30, 30, 32, 40, 52]);
  const steps = [{ scale_id: "s", from_heads: 1, amount: 30 }, { scale_id: "s", from_heads: 9, amount: 38 }];
  expect([0, 1, 8, 9].map((n) => payFor({ basis: "scale", scale_id: "s" }, steps, n))).toEqual([0, 30, 30, 38]);
});
