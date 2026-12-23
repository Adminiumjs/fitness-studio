// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, field, has, press, settle, textOf, type } from "../../testing/render.tsx";
import { openStaff } from "../../testing/staff.tsx";

afterEach(clean);
/** A studio with nothing taught and nothing sold yet: what a new owner meets. */
const EMPTY = ["class_groups", "class_types", "class_type_instructors", "drop_ins", "pack_products", "membership_plans", "plan_class_types", "plan_locations", "sessions", "timetable_slots", "bookings", "waiting_list", "orders", "order_lines", "memberships"];
const empty = { prepare: (t: Map<string, Record<string, unknown>[]>) => { for (const name of EMPTY) t.set(name, []); } };
const part = () => dialog().querySelector<HTMLElement>('[aria-label="Groups of classes"]')!;
const options = (label: string) => [...(field(dialog(), label) as unknown as HTMLSelectElement).options].map((o) => o.textContent);
const choose = async (label: string, name: string) => {
  const pick = field(dialog(), label) as unknown as HTMLSelectElement;
  await act(async () => { pick.value = [...pick.options].find((o) => o.textContent === name)!.value; pick.dispatchEvent(new Event("change", { bubbles: true })); });
  await settle();
};
const disabled = (name: string) => (control(dialog(), name) as HTMLButtonElement).disabled;

describe("groups of classes", () => {
  it("lets a new studio make everything a pack needs, in the first set-up", async () => {
    const { page, port } = await openStaff("setup", "katrin", { ...empty, rest: "3" });
    for (const words of ["No single price yet.", "No kind of class yet.", "No pack is sold here yet.", "No membership is sold here yet."]) expect(textOf(page)).toContain(words);
    await press(control(page, "Add a pack"));
    expect(textOf(dialog())).toContain("Add a kind of class first");
    await press(control(dialog(), "Cancel"));
    await press(control(page, "Add a single price"));
    await type(field(dialog(), "Name"), "Drop-in");
    await type(field(dialog(), "Price, tax included"), "18");
    await press(control(dialog(), "Save"));
    for (const name of ["Mat Pilates", "Vinyasa Yoga"]) {
      await press(control(page, "Add a kind of class"));
      await type(field(dialog(), "Name"), name);
      await press(control(dialog(), "Save"));
    }
    await press(control(page, "Add a pack"));
    await type(field(dialog(), "Name"), "Ten Classes");
    await type(field(dialog(), "Price, tax included"), "150");
    expect(disabled("Save")).toBe(true);
    expect(textOf(dialog())).toContain("Choose what it is good for.");
    // No group yet: the way to make one stands open.
    await press(control(part(), "Add a group"));
    await type(field(part(), "Name of the group"), "Every class");
    for (const name of ["Mat Pilates", "Vinyasa Yoga"]) await press(field(part(), name));
    await press(control(part(), "Save the group"));
    expect(textOf(part())).toContain("Mat Pilates, Vinyasa Yoga");
    expect(options("Good for")).toEqual(["Every class", "Only Mat Pilates", "Only Vinyasa Yoga"]);
    await press(control(dialog(), "Save"));
    const [group] = await port.rows("class_groups");
    expect(await port.rows("pack_products")).toMatchObject([{ name: "Ten Classes", covers: "category", group_id: group!["id"] }]);
    expect((await port.rows("class_types")).map((k) => k["group_id"])).toEqual([group!["id"], group!["id"]]);
  });
  it("sells no pack for a group with no class in it", async () => {
    const { page } = await openStaff("pricelist", "katrin");
    await press(control(page, "Add a pack"));
    await type(field(dialog(), "Name"), "Empty");
    await type(field(dialog(), "Price, tax included"), "50");
    expect(disabled("Save")).toBe(false);
    await press(control(part(), "Groups of classes"));
    await press(control(part(), "Add a group"));
    await type(field(part(), "Name of the group"), "reformer");
    expect(textOf(part())).toContain("This exists already.");
    await type(field(part(), "Name of the group"), "Aerial");
    await press(control(part(), "Save the group"));
    expect(textOf(dialog())).toContain("No class is in this group yet");
    expect(disabled("Save")).toBe(true);
    await choose("Good for", "Reformer");
    expect(disabled("Save")).toBe(false);
  });
  it("refuses to delete one that is used, and says by what", async () => {
    const { page, port } = await openStaff("places", "katrin", { rest: "kinds" });
    await press(control(page, "Change Barre Burn"));
    await press(control(part(), "Groups of classes"));
    await press(control(part(), "Delete Reformer"));
    expect(textOf(part())).toMatch(/“Reformer” is still used.*Packs: Reformer Five.*Classes: Reformer Flow, Reformer Strong/);
    expect(has(part(), "Delete it")).toBe(false);
    await press(control(part(), "Close"));
    // One nothing uses goes, once asked.
    await press(control(part(), "Add a group"));
    await type(field(part(), "Name of the group"), "Spare");
    await press(control(part(), "Save the group"));
    await press(control(part(), "Delete Spare"));
    await press(control(part(), "Delete it"));
    expect((await port.rows("class_groups")).map((g) => g["name"])).not.toContain("Spare");
  });
  it("keeps one that only what was sold or booked still names, and says why", async () => {
    const { page, port } = await openStaff("places", "katrin", { rest: "kinds", prepare: (t) => { for (const k of t.get("class_types")!) if (String(k["name"]).startsWith("Reformer")) k["group_id"] = null; t.get("pack_products")!.forEach((p) => { if (p["covers"] === "category") Object.assign(p, { covers: "item", group_id: null, class_type_id: t.get("class_types")![0]!["id"] }); }); } });
    await press(control(page, "Change Barre Burn"));
    await press(control(part(), "Groups of classes"));
    await press(control(part(), "Delete Reformer"));
    await press(control(part(), "Delete it"));
    expect(textOf(part())).toContain("Classes held or packs sold before still name “Reformer”");
    expect((await port.rows("class_groups")).map((g) => g["name"])).toContain("Reformer");
  });
  it("renames one, moves its classes, and the timetable follows", async () => {
    const { page, port } = await openStaff("pricelist", "katrin");
    await press(control(page, "Change Reformer Five"));
    await press(control(part(), "Groups of classes"));
    await press(control(part(), "Change Reformer"));
    expect(textOf(part())).toContain("the ones already sold too");
    await type(field(part(), "Name of the group"), "Machines");
    await press(field(part(), "Mat Pilates"));
    expect(textOf(part())).toContain("“Mat Pilates” is in “Mat, yoga and barre” and “Every class” already, and two groups are the most.");
    await press(field(part(), "Mat Pilates"));
    await press(field(part(), "Reformer Strong"));
    await press(control(part(), "Save the group"));
    expect(options("Good for")).toContain("Machines");
    const strong = (await port.rows("class_types")).find((k) => k["name"] === "Reformer Strong")!;
    expect(strong["group_id"]).toBeNull();
    const ahead = (await port.rows("sessions")).filter((s) => s["class_type_id"] === strong["id"] && s["state"] === "planned" && String(s["starts_at"]) > "2026-10-16");
    expect(ahead.length).toBeGreaterThan(0);
    expect(new Set(ahead.map((s) => s["group_id"]))).toEqual(new Set([null]));
  });
  it("leaves a pack that is there already good for what it was", async () => {
    const { page } = await openStaff("pricelist", "katrin");
    await press(control(page, "Change Reformer Five"));
    const chosen = () => { const pick = field(dialog(), "Good for") as unknown as HTMLSelectElement; return pick.options[pick.selectedIndex]!.textContent; };
    expect(chosen()).toBe("Reformer");
    await press(control(part(), "Groups of classes"));
    await press(control(part(), "Add a group"));
    await type(field(part(), "Name of the group"), "Spare");
    await press(control(part(), "Save the group"));
    expect(textOf(part())).toContain("Spare");
    expect(chosen()).toBe("Reformer");
  });
  it("ticks a class into a group in its own sheet, two at most", async () => {
    const { page, port } = await openStaff("places", "katrin", { rest: "kinds" });
    await press(control(page, "Change Barre Burn"));
    const box = dialog().querySelector<HTMLElement>("fieldset:has(legend)") !== null ? [...dialog().querySelectorAll("fieldset")].find((f) => textOf(f).startsWith("Groups it is in"))! : null!;
    expect([...box.querySelectorAll("input")].filter((i) => i.checked)).toHaveLength(2);
    await press(field(box, "Reformer"));
    expect(textOf(box)).toContain("two groups are the most");
    expect(disabled("Save")).toBe(true);
    await press(field(box, "Mat, yoga and barre"));
    // Its own row in a group's form follows the ticks above, and is not a second place to change them.
    await press(control(part(), "Groups of classes"));
    await press(control(part(), "Change Mat, yoga and barre"));
    expect(field(part(), /^Barre Burn/)).toMatchObject({ checked: false, disabled: true });
    await press(control(part(), "Cancel"));
    await press(control(part(), "Change Reformer"));
    expect(field(part(), /^Barre Burn/)).toMatchObject({ checked: true, disabled: true });
    await press(control(part(), "Cancel"));
    await press(control(dialog(), "Save"));
    const named = new Map((await port.rows("class_groups")).map((g) => [g["id"], g["name"]]));
    const barre = (await port.rows("class_types")).find((k) => k["name"] === "Barre Burn")!;
    expect([named.get(barre["group_id"]), named.get(barre["wide_group_id"])]).toEqual(["Reformer", "Every class"]);
  });
  it("ticks a whole group into a plan", async () => {
    const { page, port } = await openStaff("pricelist", "katrin");
    await press(control(page, "Add a membership plan"));
    await type(field(dialog(), "Name"), "Machines");
    await type(field(dialog(), "Price, tax included"), "99");
    await choose("Classes", "The kinds of class chosen");
    expect(part()).not.toBeNull();
    await press(control(dialog(), "All of Reformer"));
    await press(control(dialog(), "Save"));
    const plan = (await port.rows("membership_plans")).find((p) => p["name"] === "Machines")!;
    expect((await port.rows("plan_class_types")).filter((x) => x["plan_id"] === plan["id"])).toHaveLength(2);
  });
});
