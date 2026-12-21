// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, field, has, press, textOf, type } from "../../testing/render.tsx";
import { openStaff } from "../../testing/staff.tsx";

afterEach(clean);
const STRONG = /18:00–18:50Reformer StrongAnna/;
const options = (el: HTMLElement) => [...el.querySelectorAll("option")].map((o) => o.textContent);

describe("the timetable", () => {
  it("shows a manager their own location: its rooms, what could not be made, what somebody changed", async () => {
    const { page } = await openStaff("schedule", "jonas");
    expect(textOf(page)).toContain("Classes a week: 29");
    expect(textOf(page)).not.toContain("Studio Alster");
    expect(textOf(page)).toContain("The instructor has another class then.");
    expect(textOf(page)).toContain("Tobias asked to start half an hour later");
    expect(textOf((await openStaff("schedule", "katrin")).page)).toContain("Studio Alster · Winterhude");
  });
  it("shows what a change does before it is saved, and the classes follow it", async () => {
    const { page, port } = await openStaff("schedule", "jonas");
    await press(control(page, STRONG));
    await type(field(dialog(), "Starts"), "18:30");
    await press(control(dialog(), "Save"));
    expect(textOf(dialog())).toMatch(/Moved: \d/);
    expect(textOf(dialog())).toContain("keeps what somebody changed (places)");
    await press(control(dialog(), "Save the change"));
    const classes = (await port.rows("sessions", { where: [{ column: "slot_id", op: "eq", value: "T13" }, { column: "starts_at", op: "gte", value: "2026-10-15T14:00:00Z" }] })).sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"])));
    expect(String(classes[0]!["starts_at"])).toBe("2026-10-16T16:30:00.000Z");
    expect(classes.find((c) => c["places_by_hand"] === true)!["starts_at"]).toBe("2026-10-30T17:00:00.000Z");
  });
  it("changes the next class alone, and marks it as changed by hand", async () => {
    const { page, port } = await openStaff("schedule", "jonas");
    await press(control(page, STRONG));
    await type(field(dialog(), "Starts"), "18:15");
    await press(control(dialog(), "Save"));
    await press(field(dialog(), /The next class only/));
    await press(control(dialog(), "Save the change"));
    expect((await port.rows("timetable_slots", { where: [{ column: "id", op: "eq", value: "T13" }] }))[0]!["starts"]).toBe("18:00");
    expect((await port.rows("sessions", { where: [{ column: "slot_id", op: "eq", value: "T13" }, { column: "time_by_hand", op: "eq", value: true }] })).map((s) => s["starts_at"])).toEqual(["2026-10-16T16:15:00.000Z"]);
  });
  it("adds a weekly class, and refuses numbers that can't be", async () => {
    const { page, port } = await openStaff("schedule", "jonas");
    await press(control(page, "Add a class"));
    await type(field(dialog(), "Class"), "mat-pilates");
    await type(field(dialog(), "Places"), "99");
    expect((control(dialog(), "Next") as HTMLButtonElement).disabled).toBe(true);
    await type(field(dialog(), "Places"), "8");
    await type(field(dialog(), "Starts"), "13:00");
    await press(control(dialog(), "Next"));
    expect(textOf(dialog())).toMatch(/Made: [45]/);
    await press(control(dialog(), "Add it"));
    expect((await port.rows("timetable_slots")).some((s) => s["starts"] === "13:00" && s["location_id"] === "L1")).toBe(true);
  });
  it("closes days, and asks about the classes somebody is in", async () => {
    const { page, port } = await openStaff("schedule", "jonas");
    await press(control(page, "Add closed days"));
    await type(field(dialog(), "From"), "2026-10-17");
    await type(field(dialog(), "Reason"), "Water in the studio");
    expect(textOf(dialog())).toContain("Classes with people in them: 3.");
    await press(control(dialog(), "Close these days"));
    expect(textOf(dialog())).toContain("Everything comes back.");
    await press(control(dialog(), "Cancel all 3"));
    const day = await port.rows("sessions", { where: [{ column: "starts_at", op: "gte", value: "2026-10-16T22:00:00Z" }, { column: "starts_at", op: "lt", value: "2026-10-17T22:00:00Z" }] });
    expect(day.every((s) => s["state"] === "cancelled")).toBe(true);
  });
  it("offers a manager neither every location to close nor another location's room", async () => {
    const { page } = await openStaff("schedule", "jonas");
    await press(control(page, "Add closed days"));
    expect(options(dialog())).toEqual(["Ottensen"]);
    await clean();
    const again = (await openStaff("schedule", "jonas")).page;
    await press(control(again, "Copy public holidays"));
    expect(options(dialog())).toEqual(["Ottensen"]);
    await clean();
    const third = (await openStaff("schedule", "jonas")).page;
    await press(control(third, STRONG));
    expect(options(field(dialog(), "Room"))).toEqual(["Reformer Room", "Studio Elbe"]);
    await clean();
    const katrin = (await openStaff("schedule", "katrin")).page;
    await press(control(katrin, "Add closed days"));
    expect(options(dialog())).toEqual(["All locations", "Ottensen", "Winterhude"]);
  });
  it("saves the week and says the made classes stay, where Adminium can't show what a change does", async () => {
    const { page, port } = await openStaff("schedule", "jonas", { without: ["preview", "holidays"] });
    expect(textOf(page)).toContain("What a change does to the classes already made can't be shown yet");
    expect(has(page, "Copy public holidays")).toBe(false);
    await press(control(page, STRONG));
    await type(field(dialog(), "Starts"), "18:30");
    await press(control(dialog(), "Save"));
    await press(control(dialog(), "Save the change"));
    expect((await port.rows("sessions", { where: [{ column: "id", op: "eq", value: "s1016-1800-ref" }] }))[0]!["starts_at"]).toBe("2026-10-16T16:00:00.000Z");
  });
  it("is not the front desk's", async () => {
    const { page } = await openStaff("schedule", "mia");
    expect(textOf(page)).not.toContain("Classes a week");
  });
});
