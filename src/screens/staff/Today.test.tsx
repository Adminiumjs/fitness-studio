// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, has, press, textOf } from "../../testing/render.tsx";
import { openStaff } from "../../testing/staff.tsx";
import { staff } from "../../staff/state.ts";

afterEach(clean);

describe("Today", () => {
  it("shows the front desk its own location: its classes, the fees to waive, and no reason of anybody", async () => {
    const { page } = await openStaff("today", "mia");
    expect(textOf(page)).toContain("Location: Ottensen");
    expect(textOf(page)).toContain("Classes4");
    expect(textOf(page)).toContain("Booked37");
    expect(textOf(page)).toContain("Checked in20");
    expect(textOf(page)).toContain("House rules missing: 2 in Reformer Flow, 18:00");
    expect(textOf(page)).toContain("No failed payments at Ottensen");
    expect(textOf(page)).toContain("Lapsed members: 5");
    expect(textOf(page)).toContain("You see the number only.");
    expect(has(page, "Open the requests")).toBe(false);
    expect(textOf(page)).not.toMatch(/can no longer train/);
  });
  it("shows Winterhude what is Winterhude's, and the owner everything", async () => {
    const emre = textOf((await openStaff("today", "emre")).page);
    expect(emre).toContain("Location: Winterhude");
    expect(emre).toContain("Moritz Engel: a payment came back, €92.00 owed");
    expect(emre).toContain("Lapsed members: 7");
    const katrin = (await openStaff("today", "katrin")).page;
    expect(textOf(katrin)).toContain("Lapsed members: 12");
    expect(has(katrin, "Open the requests")).toBe(true);
    expect(textOf(katrin)).toContain("Classes with no pay rule");
  });
  it("waives a fee, and says that the mark stays", async () => {
    const { page, port } = await openStaff("today", "mia");
    await press(control(page, "Waive the fee of Marco Ruiz"));
    expect(textOf(dialog())).toContain("the mark still counts");
    await press(control(dialog(), "Waive the fee"));
    expect(textOf(page)).toContain("Flat fees that can still be waived: 1");
    expect((await port.rows("fees", { where: [{ column: "state", op: "eq", value: "waived" }] })).some((f) => f["waived_by"] === "Mia Schulz")).toBe(true);
  });
  it("says it can't reach Adminium, and draws nothing in its place", async () => {
    const { page } = await openStaff("today", "mia", { offline: true });
    expect(textOf(page)).toContain("Can't reach Adminium right now.");
    expect(textOf(page)).not.toContain("Booked");
  });
  it("asked too much at once, it says to wait", async () => {
    const { page } = await openStaff("today", "mia", { offline: "busy" });
    expect(textOf(page)).toContain("Too much was asked at once. Wait a minute, then try again.");
  });
  it("before the second factor is there, says that and not that the role may not", async () => {
    const { page } = await openStaff("today", "anna", { offline: "refused", secondFactorNeeded: true });
    expect(textOf(page)).toContain("This opens once your second factor is set up.");
    expect(textOf(page)).not.toContain("Your role may not do this.");
    expect(textOf((await openStaff("today", "anna", { offline: "refused" })).page)).toContain("Your role may not do this.");
  });
  it("gives an instructor their own classes at both locations, and marks one as taught", async () => {
    const { page, port } = await openStaff("today", "anna");
    expect(textOf(page)).toContain("Winterhude");
    expect(textOf(page)).not.toContain("Location:");
    await press(control(page, "Mark as taught · people: 12"));
    await press(control(dialog(), "Mark as taught"));
    expect(textOf(page)).toContain("12 people → €42.00");
    expect((await port.rows("sessions", { where: [{ column: "state", op: "eq", value: "taught" }] })).length).toBeGreaterThan(0);
  });
  it("opens a class", async () => {
    const { page } = await openStaff("today", "mia");
    await press([...page.querySelectorAll<HTMLElement>("tbody tr")].find((r) => textOf(r).includes("18:00") && textOf(r).includes("Reformer Flow"))!.querySelector("a")!);
    expect(staff.get()).toMatchObject({ view: "session", rest: "s1015-1800-ref" });
  });
});
