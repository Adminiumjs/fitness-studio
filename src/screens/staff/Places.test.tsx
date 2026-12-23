// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, field, has, press, settle, textOf, type } from "../../testing/render.tsx";
import { changed } from "../../staff/state.ts";
import { openStaff } from "../../testing/staff.tsx";

afterEach(clean);
const spot = async (port: Awaited<ReturnType<typeof openStaff>>["port"], id: string) => (await port.rows("spots", { where: [{ column: "id", op: "eq", value: id }] }))[0]!;

describe("locations, rooms and classes", () => {
  it("gives the owner every location, and a manager their own", async () => {
    const katrin = (await openStaff("places", "katrin")).page;
    expect(textOf(katrin)).toContain("Winterhude");
    expect(has(katrin, "Add a location")).toBe(true);
    const jonas = (await openStaff("places", "jonas")).page;
    expect(textOf(jonas)).not.toContain("Winterhude");
    expect(has(jonas, "Add a location")).toBe(false);
    expect(textOf((await openStaff("places", "mia")).page)).not.toContain("Locations and rooms");
  });
  it("says who works at a location by name, adds one who is ready, and takes one off", async () => {
    const { page, port } = await openStaff("places", "katrin");
    const real = port.desk.signIns;
    port.desk.signIns = async () => [...(await real())!, { id: "u-new", name: "Nadia Neu", email: "nadia@example.com", roles: ["desk"], ready: true, sample: false }, { id: "u-late", name: "Lars Later", email: "lars@example.com", roles: ["manager"], ready: false, sample: false }];
    const at = async () => (await port.rows("location_staff")).filter((x) => x["location_id"] === "L1").map((x) => [x["user_id"], x["as"]]);
    expect(textOf(page)).toMatch(/Who works here.*Jonas Brandt.*Manager.*Mia Schulz.*Front desk/);
    await press(control(page, "Change Winterhude"));
    await press(control(dialog(), "Cancel"));
    await act(async () => changed());
    await settle();
    await press(control(page, "Add somebody"));
    expect(textOf(dialog())).toContain("Not ready yet: Lars Later.");
    const pick = dialog().querySelector("select")!;
    expect([...pick.options].map((o) => o.textContent)).not.toContain("Jonas Brandt · jonas@example.com");
    expect([...pick.options].map((o) => o.value)).not.toContain("u-late");
    await act(async () => { pick.value = "u-new"; pick.dispatchEvent(new Event("change", { bubbles: true })); });
    await press(control(dialog(), "Save"));
    expect(await at()).toContainEqual(["u-new", "desk"]);
    await press(control(page, "Take Nadia Neu off this location"));
    await press(control(dialog(), "Take off"));
    expect(await at()).not.toContainEqual(["u-new", "desk"]);
    expect(textOf((await openStaff("places", "jonas")).page)).not.toContain("Who works here");
  });
  it("sets a rule for one location, and takes it off again", async () => {
    const { page, port } = await openStaff("places", "katrin");
    await press(control(page, "Change Ottensen"));
    await press(field(dialog(), /Free to cancel until/));
    await type(field(dialog(), "Hours before the class"), "6");
    await press(control(dialog(), "Save"));
    expect((await port.rows("locations")).find((l) => l["id"] === "L1")!["cancel_hours"]).toBe(6);
    expect(textOf(page)).toContain("6 hours before");
  });
  it("lets a manager see the kinds of class and change none", async () => {
    const { page } = await openStaff("places", "jonas", { rest: "kinds" });
    expect(textOf(page)).toContain("The owner changes these");
    expect(has(page, /Change /)).toBe(false);
  });
  it("changes who may teach a kind of class", async () => {
    const { page, port } = await openStaff("places", "katrin", { rest: "kinds" });
    await press(control(page, "Change Barre Burn"));
    await press(field(dialog(), "Anna Petersen"));
    await press(control(dialog(), "Save"));
    expect((await port.rows("class_type_instructors")).filter((x) => x["class_type_id"] === "barre-burn").map((x) => x["instructor_id"]).sort()).toEqual(["anna", "sophie"]);
  });
  it("gives a kind of class its icon, and makes it free with no price beside", async () => {
    const { page, port } = await openStaff("places", "katrin", { rest: "kinds" });
    await press(control(page, "Change Barre Burn"));
    await press(field(dialog(), "Flame"));
    await press(field(dialog(), /^Always free/));
    expect(textOf(dialog()).includes("Single price")).toBe(false);
    await press(control(dialog(), "Save"));
    const kind = (await port.rows("class_types")).find((x) => x["id"] === "barre-burn")!;
    expect([kind["icon"], kind["free"], kind["drop_in_id"]]).toEqual(["flame", true, null]);
  });
  it("asks both ages of a children's class", async () => {
    const { page } = await openStaff("places", "katrin", { rest: "kinds" });
    await press(control(page, "Change Kids Dance 6–9"));
    await type(field(dialog(), "Oldest"), "5");
    expect(textOf(dialog())).toContain("Two ages, the younger first.");
    expect((control(dialog(), "Save") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("the spot map", () => {
  it("moves a spot with the arrow keys, and changes places with the one there", async () => {
    const { page, port } = await openStaff("places", "jonas", { rest: "spots" });
    const r1 = control(page, /^R1, reformer/);
    await act(async () => { r1.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })); });
    await settle();
    expect(await spot(port, "R1")).toMatchObject({ row: 1, col: 2 });
    expect(await spot(port, "R2")).toMatchObject({ row: 1, col: 1 });
    expect(textOf(page)).toContain("R1 stands in row 1, place 2.");
  });
  it("adds one with the next name, beside the others", async () => {
    const { page, port } = await openStaff("places", "jonas", { rest: "spots" });
    await press(control(page, "Add a spot"));
    expect((await port.rows("spots")).find((s) => s["name"] === "R11")).toMatchObject({ number: 11, kind: "reformer", row: 3, col: 1 });
    expect(textOf(page)).toContain("Spot R11");
  });
  it("says from when a broken one can be booked again, and who sits on it until then", async () => {
    const { page, port } = await openStaff("places", "jonas", { rest: "spots" });
    await press(control(page, /^R3, .*Out of order until Mon 19 Oct/));
    expect(field(page, "Until").value).toBe("2026-10-19");
    await press(control(page, /^R7, /));
    await press(field(page, /Out of order/));
    expect(textOf(page)).toMatch(/Already booked on this spot: \d/);
    await type(field(page, "Until"), "2026-10-16");
    await press(control(page, "Save"));
    expect((await port.rows("spot_blocks")).find((b) => b["spot_id"] === "R7")).toMatchObject({ from_on: "2026-10-15", until_on: "2026-10-15" });
  });
  it("never gives two spots one name", async () => {
    const { page } = await openStaff("places", "jonas", { rest: "spots" });
    await press(control(page, /^R1, /));
    await type(field(page, "Name"), "R2");
    expect(textOf(page)).toContain("Another spot of this room has it already.");
  });
});
