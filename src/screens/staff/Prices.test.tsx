// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, field, has, press, textOf, type } from "../../testing/render.tsx";
import { openStaff } from "../../testing/staff.tsx";

afterEach(clean);

describe("prices", () => {
  it("shows every fact of a plan; only the owner changes it", async () => {
    const owner = (await openStaff("pricelist", "katrin")).page;
    for (const words of ["€1,467.00", "for children, joined by a guardian", "Intro offer", "sold at the desk", "yes: 41 · no answer yet: 12 · keep theirs: 3"]) expect(textOf(owner), words).toContain(words);
    const desk = (await openStaff("pricelist", "mia")).page;
    expect(textOf(desk)).toContain("The owner changes the prices.");
    expect(textOf(desk)).not.toContain("Winterhude Four");
    expect(textOf(desk)).not.toContain("New prices waiting");
    expect(has(desk, "Add a membership plan")).toBe(false);
  });
  it("refuses what German law refuses, in words, before it is saved", async () => {
    const { page } = await openStaff("pricelist", "katrin");
    await press(control(page, "Add a membership plan"));
    await type(field(dialog(), "Name"), "Long one");
    await type(field(dialog(), "Price, tax included"), "50");
    await type(field(dialog(), "Minimum term (payments)"), "30");
    expect(textOf(dialog())).toContain("Germany allows a first minimum term of 24 months at most.");
    expect((control(dialog(), "Save") as HTMLButtonElement).disabled).toBe(true);
    await type(field(dialog(), "Minimum term (payments)"), "");
    await type(field(dialog(), "Paid every"), "12");
    expect(textOf(dialog())).toContain("A yearly plan can't renew for another year in Germany");
    await type(field(dialog(), "Ends by itself after (payments)"), "1");
    expect((control(dialog(), "Save") as HTMLButtonElement).disabled).toBe(false);
  });
  it("asks before anybody already in is asked for a new price", async () => {
    const { page, port } = await openStaff("pricelist", "katrin");
    await press(control(page, "Change Flex Unlimited"));
    await type(field(dialog(), "Price, tax included"), "155");
    await press(control(dialog(), "Save"));
    expect(textOf(dialog())).toContain("Ask the members already on this plan?");
    await press(control(dialog(), "Leave them"));
    expect((await port.rows("membership_plans", { where: [{ column: "name", op: "eq", value: "Flex Unlimited" }] }))[0]).toMatchObject({ price: 155 });
  });
  it("lists who said yes, who hasn't answered and who keeps the old price", async () => {
    const { page } = await openStaff("pricelist", "katrin", { rest: "eight-a-month" });
    expect(textOf(page)).toContain("Silence keeps the old price");
    await press(control(page, "Keep their price (3)"));
    expect(textOf(page)).toContain("keeps €89.00");
  });
});
