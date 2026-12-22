// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { clean, control, dialog, field, has, press, settle, textOf, type } from "../../testing/render.tsx";
import { openStaff } from "../../testing/staff.tsx";

afterEach(async () => {
  vi.useRealTimers();
  await clean();
});
const AT = "2026-10-15T17:05";

describe("letting people in at the desk", () => {
  const ask = async (page: HTMLElement, text: string) => {
    await type(field(page, "Exact e-mail or pass code"), text);
    await press(control(page, "Check in"));
  };
  it("names the person and the class, and lets them in once", async () => {
    const { page } = await openStaff("checkin", "mia", { now: AT });
    await ask(page, "svenja.paulsen@example.com");
    expect(textOf(page)).toContain("Svenja Paulsen · Reformer Flow 18:00 · R7 · checked in");
    await ask(page, "svenja.paulsen@example.com");
    expect(textOf(page)).toContain("Already in since 17:05");
  });
  it("says why not, each with its reason", async () => {
    const { page } = await openStaff("checkin", "mia", { now: AT });
    await ask(page, "greta.lind@example.com");
    expect(textOf(page)).toContain("The booking is at Winterhude");
    await ask(page, "daniel.roth@example.com");
    expect(textOf(page)).toContain("No booking today");
    await ask(page, "yusuf.demir@example.com");
    expect(textOf(page)).toContain("No booking until Mon 19 Oct");
    await ask(page, "nobody@example.com");
    expect(textOf(page)).toContain("Nobody has this pass or address");
    const early = await openStaff("checkin", "mia");
    await ask(early.page, "svenja.paulsen@example.com");
    expect(textOf(early.page)).toContain("Not valid yet: from 17:00");
  });
  it("has the house rules signed, then lets them in", async () => {
    const { page, port } = await openStaff("checkin", "mia", { now: AT });
    await ask(page, "marlene.otto@example.com");
    await press(control(page, "Sign the house rules now"));
    await type(field(dialog(), "Type your full name to sign"), "Marlene Otto");
    await press(control(dialog(), "Sign and check in"));
    expect(textOf(page)).toContain("Marlene Otto · Reformer Flow 18:00 · R1 · checked in");
    expect((await port.rows("rule_signatures", { where: [{ column: "person_id", op: "eq", value: "marlene-otto" }] })).some((r) => r["where"] === "kiosk")).toBe(true);
  });
  it("finds today's bookings by name, and lets in from there too where no pass can be read", async () => {
    const { page } = await openStaff("checkin", "mia", { now: AT, without: ["pass"] });
    expect(textOf(page)).toContain("Passes can't be read here yet.");
    await type(field(page, /^Name/), "vollmer");
    await press(control(page, "Check in: Dirk Vollmer"));
    expect(textOf(page)).toContain("In 17:05");
  });
});

describe("the tablet by the door", () => {
  const ask = async (page: HTMLElement, text: string) => {
    await type(page.querySelector("#k-email"), text);
    await press(control(page, "Check in"));
  };
  it("has no menu, greets by first name, spot and time", async () => {
    const { page } = await openStaff("checkin", "kiosk-o", { now: AT });
    expect(page.querySelector("nav")).toBeNull();
    await ask(page, "svenja.paulsen@example.com");
    expect(textOf(page)).toContain("Welcome, Svenja");
    expect(textOf(page)).toContain("R7 · 18:00 · Reformer Flow");
    expect(textOf(page)).not.toContain("Paulsen");
    await press(control(page, "Next person"));
    expect(textOf(page)).not.toContain("Svenja");
  });
  it("names nobody it turns away, and forgets them", async () => {
    const { page } = await openStaff("checkin", "kiosk-o", { now: AT });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await type2(page, "greta.lind@example.com");
    expect(textOf(page)).toContain("This pass isn't for this location today.");
    expect(textOf(page)).not.toMatch(/Greta|Winterhude/);
    await act(async () => { await vi.advanceTimersByTimeAsync(10_500); });
    expect(textOf(page)).toContain("Today's classes at Ottensen only.");
  });
  it("asks for the first signature of whoever just showed their pass", async () => {
    const { page } = await openStaff("checkin", "kiosk-o", { now: AT });
    await ask(page, "marlene.otto@example.com");
    expect(textOf(page)).toContain("Before you go in: house rules");
    await press(control(page, "Sign and check in"));
    expect(textOf(page)).toContain("Type your first and family name.");
    await type(field(page, "Type your full name to sign"), "Marlene Otto");
    await press(control(page, "Sign and check in"));
    expect(textOf(page)).toContain("Welcome, Marlene");
  });
  it("switched off, or with no door to stand on, sends everybody to the desk", async () => {
    const off = await openStaff("checkin", "kiosk-o", { prepare: (t) => { t.get("settings")![0]!["kiosk_on"] = false; } });
    expect(textOf(off.page)).toContain("Check in at the desk today");
    expect(off.page.querySelector("input")).toBeNull();
    expect(textOf((await openStaff("checkin", "kiosk-o", { without: ["pass"] })).page)).toContain("Check in at the desk today");
  });
  it("is left by holding the mark, and nothing says so", async () => {
    const { page } = await openStaff("checkin", "kiosk-o", { now: AT });
    expect(has(page, /Leave/)).toBe(false);
    const mark = control(page, "The studio's mark");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await act(async () => { mark.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); await vi.advanceTimersByTimeAsync(2_600); });
    vi.useRealTimers();
    await settle();
    expect(textOf(dialog())).toContain("Staff only.");
  });
});

/** Types and presses while the clock is held still. */
async function type2(page: HTMLElement, text: string): Promise<void> {
  const input = page.querySelector<HTMLInputElement>("#k-email")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.advanceTimersByTimeAsync(5);
  });
  await act(async () => {
    control(page, "Check in").click();
    await vi.advanceTimersByTimeAsync(50);
  });
}
