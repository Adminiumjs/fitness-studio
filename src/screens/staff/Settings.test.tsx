// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, field, has, press, settle, textOf, type } from "../../testing/render.tsx";
import { BEFORE_SETTINGS } from "../../staff/facts.ts";
import { changed } from "../../staff/state.ts";
import { openStaff } from "../../testing/staff.tsx";

afterEach(clean);
const disabled = (el: Element) => (el as HTMLButtonElement).disabled;

describe("settings", () => {
  it("writes only what changed, and it reaches the classes to come", async () => {
    const { page, port } = await openStaff("settings", "katrin");
    expect(disabled(control(page, "Save the settings"))).toBe(true);
    await type(field(page, "Free to cancel until (hours before)"), "6");
    expect(textOf(page)).toContain("Not saved yet.");
    await press(control(page, "Save the settings"));
    expect((await port.rows("settings"))[0]).toMatchObject({ cancel_hours: 6, strikes_count: 3 });
    const [s] = await port.rows("sessions", { where: [{ column: "id", op: "eq", value: "s1016-1800-ref" }] });
    expect(Date.parse(String(s!["starts_at"])) - Date.parse(String(s!["cancel_until"]))).toBe(6 * 3_600_000);
    expect(textOf(page)).toContain("Everything is saved.");
  });
  it("refuses a flat fee above what an empty place costs, and one with no such figure", async () => {
    const { page } = await openStaff("settings", "katrin");
    await type(field(page, "Amount"), "30");
    expect(textOf(page)).toContain("More than an empty place costs you.");
    expect(disabled(control(page, "Save the settings"))).toBe(true);
    await type(field(page, "What an empty place typically costs you"), "");
    expect(textOf(page)).toContain("State this first: without it no fee may be asked.");
    await press(control(page, "Discard"));
    expect(textOf(page)).not.toContain("State this first");
  });
  it("gives a tablet its sign-in, which is listed at the tablet's location too", async () => {
    const { page, port } = await openStaff("settings", "katrin");
    const real = port.desk.signIns;
    port.desk.signIns = async () => [...(await real())!, { id: "u-door", name: "Door two", email: "door2@example.com", roles: ["kiosk"], ready: true, sample: false }];
    await act(async () => changed());
    await settle();
    await press(control(page, "The sign-in of Tablet at the Winterhude door"));
    const pick = dialog().querySelector("select")!;
    expect([...pick.options].map((o) => o.value)).toEqual(["", "@kiosk-w", "u-door"]);
    await act(async () => { pick.value = "u-door"; pick.dispatchEvent(new Event("change", { bubbles: true })); });
    await press(control(dialog(), "Save"));
    expect((await port.rows("devices")).find((d) => d["id"] === "dev-w1")).toMatchObject({ user_id: "u-door" });
    expect((await port.rows("location_staff")).find((x) => x["user_id"] === "u-door")).toMatchObject({ location_id: "L2", as: "kiosk" });
  });
  it("offers no way to record notes and coins, and says why", async () => {
    const { page } = await openStaff("settings", "katrin");
    expect(textOf(page)).toContain("Notes and coins are never recorded here");
    expect(textOf(page)).not.toMatch(/penalt/i);
  });
  it("starts a legal text from a draft of the studio's own country, with its own facts in it, and publishes nothing", async () => {
    const { page } = await openStaff("settings", "katrin");
    await press(control(page, "Right to withdraw"));
    const text = dialog()!.querySelector("textarea")!;
    expect(text.readOnly).toBe(true);
    expect(text.value).toContain("Sie haben das Recht, binnen vierzehn Tagen");
    expect(text.value).toContain("Hafenlicht Studio");
    expect(textOf(dialog())).toContain("Written in German");
    expect(textOf(dialog())).toContain("This is not legal advice and doesn't replace a lawyer.");
  });
  it("lists what to check by a professional: the studio's country first, where to change it, and an issue the owner sends", async () => {
    const { page } = await openStaff("settings", "katrin");
    const list = page.querySelector("[aria-labelledby=points-title]")!;
    expect(textOf(list)).toContain("No lawyer or tax adviser has read them, and they are not legal advice.");
    expect(textOf(list)).toContain("An issue is public: write no names and nothing about your members.");
    expect([...list.querySelectorAll("h4")].map(textOf)).toEqual(["For Germany", "For every country"]);
    expect(textOf(list)).not.toContain("The law of your state");
    const point = (title: string) => [...list.querySelectorAll("details")].find((d) => textOf(d.querySelector("summary")).startsWith(title))!;
    const legal = point("Your terms as a whole");
    for (const words of ["Ask a lawyer", "What the app does", "Why it may be different for you", "Our choice"]) expect(textOf(legal)).toContain(words);
    expect([...legal.querySelectorAll("a")].map((a) => a.getAttribute("href")!.split("?")[0])).toEqual(["/studio/legal", "https://github.com/Adminiumjs/fitness-studio/issues/new"]);
    expect(legal.outerHTML).not.toContain("Hafenlicht");
    expect(textOf(point("Starting before the 14 days are over"))).toContain("These words are part of the app.");
    expect(textOf(point("A purchase prepared at the desk"))).toContain("Open the e-mails in Adminium");
    const fee = point("The flat fee for a late cancel");
    await press(control(fee as HTMLElement, "Go to the setting"));
    expect(document.activeElement?.closest("[id^=set-]")?.id).toBe("set-fee");
    // Another country: its own points take their place at once.
    await type(field(page, "Country"), "US");
    expect([...list.querySelectorAll("h4")].map(textOf)[0]).toBe("For United States");
  });
  it("refuses a colour white words can't be read on", async () => {
    const { page } = await openStaff("settings", "katrin");
    await type(field(page, "Your colour"), "#ffee00");
    expect(textOf(page)).toContain("White words can't be read on this colour.");
  });
  it("switches one tablet off at once", async () => {
    const { page, port } = await openStaff("settings", "katrin");
    await press(field(page, /Tablet at the Winterhude door/));
    expect((await port.rows("devices")).filter((d) => d["active"] === false)).toHaveLength(1);
  });
  it("publishes the next house rules and keeps the last ones", async () => {
    const { page, port } = await openStaff("settings", "katrin");
    await press(control(page, "Write the next version"));
    expect(textOf(dialog())).toContain("Everybody signs again before their next class.");
    expect(disabled(control(dialog(), "Publish it"))).toBe(true);
    await type(field(dialog(), "The rules, one a line"), "Be kind.\nBe on time.");
    await press(control(dialog(), "Publish it"));
    expect((await port.rows("house_rules")).map((r) => [r["version"], r["state"]])).toEqual([[2, "replaced"], [3, "replaced"], [4, "current"]]);
    expect(textOf(page)).toContain("Be on time.");
  });
  it("is the owner's alone", async () => {
    for (const as of ["jonas", "mia", "anna"]) for (const view of ["settings", "setup"] as const) expect(has((await openStaff(view, as)).page, /Save the settings|Next/)).toBe(false);
  });
});

describe("the first set-up", () => {
  it("asks for the studio first, on Today and here", async () => {
    const fresh = { prepare: (t: Map<string, Record<string, unknown>[]>) => { t.get("settings")![0]!["studio_name"] = null; } };
    const today = await openStaff("today", "katrin", fresh);
    expect(textOf(today.page)).toContain("Set up your studio");
    const { page, port } = await openStaff("setup", "katrin", fresh);
    expect(textOf(page)).toContain("The studio needs a name.");
    expect(disabled(control(page, "Next"))).toBe(true);
    await type(field(page, "Name"), "New Studio");
    await press(control(page, "Next"));
    expect((await port.rows("settings"))[0]).toMatchObject({ studio_name: "New Studio" });
    expect(textOf(page)).toContain("Add a location");
  });
  it("starts a new install from Adminium's own defaults", async () => {
    const { page, port } = await openStaff("settings", "katrin", { prepare: (t) => { t.set("settings", []); } });
    expect(await port.rows("settings")).toHaveLength(1);
    expect((field(page, "Marks before booking stops") as HTMLInputElement).value).toBe("3");
    expect(textOf(page)).toContain("The studio needs a name.");
    await type(field(page, "Name"), "New Studio");
    expect(disabled(control(page, "Save the settings"))).toBe(false);
  });
  it("goes on from the first step with nothing but a name", async () => {
    for (const settings of [[], [{ id: "1", ...BEFORE_SETTINGS }]]) {
      const { page, port } = await openStaff("setup", "katrin", { prepare: (t) => { t.set("settings", settings); } });
      await type(field(page, "Name"), "New Studio");
      await press(control(page, "Next"));
      expect((await port.rows("settings"))[0]).toMatchObject({ studio_name: "New Studio" });
      expect(textOf(page)).toContain("Add a location");
    }
  });
  it("does not call it ready while the made-up studio is in", async () => {
    const { page } = await openStaff("setup", "katrin", { rest: "8" });
    expect(textOf(page)).toContain("Remove the made-up studio first: its classes would take real bookings.");
    expect(textOf(page)).not.toContain("Open this app in Adminium");
    const remove = (await openStaff("setup", "katrin", { rest: "6" })).page;
    await press(control(remove, "Remove it"));
    expect(textOf(dialog())).toContain("What you added or changed yourself stays.");
    await press(control(dialog(), "Remove it"));
    await press(control(remove, "8 Ready?"));
    expect(textOf(remove)).toContain("Ready. Members can sign in, join and book");
  });
  it("stops at the owner's missing second factor", async () => {
    const { page } = await openStaff("setup", "katrin", { rest: "8", secondFactorNeeded: true });
    expect(textOf(page)).toMatch(/Your second factor.*Still to do/);
  });
});
