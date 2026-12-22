// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, has, press, textOf } from "../../testing/render.tsx";
import { openStaff } from "../../testing/staff.tsx";

afterEach(clean);

describe("reports", () => {
  it("shows the owner every location's figures, and never a member's name", async () => {
    const { page, port } = await openStaff("reports", "katrin");
    const text = textOf(page);
    for (const words of ["Ottensen · Reformer Room", "Winterhude · Studio Alster", "€12,418.00", "Money by location", "a debit of €89.00 came back on Thu 8 Oct", "fewer than 5"]) expect(text, words).toContain(words);
    for (const p of await port.rows("people")) expect(text).not.toContain(String(p["name"]));
  });
  it("says a small group at one location is too few, and leads back to all of them", async () => {
    const { page } = await openStaff("reports", "katrin", { place: "L2" });
    expect(textOf(page)).toContain("Too few to show for Winterhude");
    expect(textOf(page)).not.toContain("Ottensen · Reformer Room");
    await press(control(page, "See all locations"));
    expect(textOf(page)).toContain("Ottensen · Reformer Room");
  });
  it("shows a manager their own location, with no way to the others", async () => {
    const { page } = await openStaff("reports", "jonas");
    expect(textOf(page)).toContain("€6,975.00");
    expect(textOf(page)).not.toContain("Winterhude");
    expect(has(page, "See all locations")).toBe(false);
  });
  it("is not the front desk's or an instructor's", async () => {
    for (const as of ["mia", "anna"]) expect(textOf((await openStaff("reports", as)).page)).not.toContain("Who stays");
  });
  it("counts nothing before the first class is taught", async () => {
    const { page } = await openStaff("reports", "katrin", { prepare: (tables) => { tables.set("sessions", []); } });
    expect(textOf(page)).toContain("Nothing to count yet");
  });
});
