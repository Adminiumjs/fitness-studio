// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, field, has, press, settle, textOf, type } from "../../testing/render.tsx";
import { goStaff } from "../../staff/state.ts";
import { openStaff } from "../../testing/staff.tsx";

afterEach(clean);
const FULL = "s1015-1800-ref";
const LATER = "s1015-1900-ref";
const FRIDAY = "s1016-1800-ref";

describe("a class", () => {
  it("is drawn for the desk with its roster, its spots and who would come off the list", async () => {
    const { page } = await openStaff("session", "mia", { rest: FULL });
    expect(textOf(page)).toContain("9 / 9");
    expect(textOf(page)).toContain("Not signed v3");
    expect(textOf(page)).toContain("R3 out of order until Mon 19 Oct");
    expect(textOf(page)).toMatch(/Lena Koch.*Holds Ten Classes \(7 left\): booked by itself until 16:00/);
    expect(textOf(page)).toMatch(/Tim Berger.*Holds nothing that pays for this class: passed over, and told/);
    expect((control(page, "Walk-in: full") as HTMLButtonElement).disabled).toBe(true);
    expect((control(page, "Check in: Svenja Paulsen") as HTMLButtonElement).disabled).toBe(true);
  });
  it("opens health answers for the owner too, and shows the desk none", async () => {
    const SAID = { lines: [{ question: "What should your instructor know?", answer: "A sprained ankle." }], confirmedOn: "2026-10-12T08:00:00Z", givenBy: null };
    const { page, port } = await openStaff("today", "katrin");
    port.desk.shares = async () => ["svenja-paulsen"];
    port.desk.health = async () => SAID;
    await act(async () => goStaff("session", FULL));
    await settle();
    await press(control(page, "Health notes of Svenja Paulsen"));
    expect(textOf(dialog())).toContain("A sprained ankle.");
    expect(textOf(dialog())).toContain("Svenja shares this with you and with whoever teaches their next class.");
    await act(async () => goStaff("member", "svenja-paulsen"));
    await settle();
    await press(control(page, "Health notes of Svenja Paulsen"));
    expect(textOf(dialog())).toContain("A sprained ankle.");
    expect(textOf((await openStaff("session", "mia", { rest: FULL })).page)).not.toContain("Health");
    expect(textOf((await openStaff("member", "mia", { rest: "svenja-paulsen" })).page)).not.toContain("Health");
  });
  it("lets people in from an hour before, once", async () => {
    const { page } = await openStaff("session", "mia", { rest: FULL, now: "2026-10-15T17:05" });
    await press(control(page, "Check in: Svenja Paulsen"));
    expect(textOf(page)).toContain("In 17:05");
    expect(has(page, "Check in: Svenja Paulsen")).toBe(false);
  });
  it("keeps a missed one on the roster, and puts it right", async () => {
    const { page } = await openStaff("session", "mia", { rest: FULL, now: "2026-10-15T18:15" });
    await press(control(page, "Missed: Dirk Vollmer"));
    expect(textOf(page)).toContain("stays on the roster");
    await press(control(page, "Came after all: Dirk Vollmer"));
    expect(has(page, "Came after all: Dirk Vollmer")).toBe(false);
  });
  it("books a walk-in by an exact address, and asks for the till's receipt number", async () => {
    const { page, port } = await openStaff("session", "mia", { rest: LATER });
    await press(control(page, "Walk-in"));
    await type(field(dialog(), /Exact e-mail/), "tim.berger@example.com");
    await press(control(dialog(), "Find"));
    expect(textOf(dialog())).toContain("holds nothing for this class");
    expect(textOf(dialog())).toContain("Five Classes");
    await press(field(dialog(), /Paid outside Adminium/));
    expect((control(dialog(), "Book Tim in") as HTMLButtonElement).disabled).toBe(true);
    await type(field(dialog(), /Till receipt no/), "K-2231");
    await press(control(dialog(), "Book Tim in"));
    expect(textOf(page)).toContain("Tim Berger is booked.");
    expect((await port.rows("payments")).some((p) => p["till_receipt"] === "K-2231" && p["amount"] === 34)).toBe(true);
  });
  it("draws Adminium's no with its reason", async () => {
    const { page } = await openStaff("session", "mia", { rest: LATER });
    await press(control(page, "Walk-in"));
    await type(field(dialog(), /Exact e-mail/), "yusuf.demir@example.com");
    await press(control(dialog(), "Find"));
    expect(textOf(dialog())).toContain("No booking until Mon 19 Oct");
    expect((control(dialog(), "Book Yusuf in") as HTMLButtonElement).disabled).toBe(true);
  });
  it("gives a place up with its cost said first, and the list moves on", async () => {
    const { page } = await openStaff("session", "mia", { rest: FULL });
    await press(control(page, "More for Svenja Paulsen"));
    expect(textOf(dialog())).toContain("a flat fee of €10.00 that can still be waived");
    await press(control(dialog(), "Give up the place"));
    expect(textOf(page)).toMatch(/R7.*Lena Koch/);
    expect(textOf(page)).toContain("The place was filled again.");
  });
  it("puts a substitute in", async () => {
    const { page, port } = await openStaff("session", "jonas", { rest: LATER });
    await press(control(page, "Substitute"));
    await press(field(dialog(), /Anna Petersen/));
    await press(control(dialog(), "Save the substitute"));
    expect((await port.rows("sessions", { where: [{ column: "id", op: "eq", value: LATER }] }))[0]).toMatchObject({ instructor_id: "anna", usual_instructor_id: "ole", substitute: 1 });
    expect(textOf(page)).toContain("with Anna (sub)");
  });
  it("calls a class off: everything comes back, and there is no switch for it", async () => {
    const { page, port } = await openStaff("session", "jonas", { rest: FRIDAY });
    await press(control(page, "Cancel the class"));
    expect(textOf(dialog())).toContain("Everything comes back.");
    expect(dialog().querySelectorAll('[role="switch"]')).toHaveLength(1);
    await press(control(dialog(), "Cancel the class"));
    expect(textOf(page)).toContain("Cancelled by the studio.");
    const left = await port.rows("bookings", { where: [{ column: "session_id", op: "eq", value: FRIDAY }] });
    expect(left.every((b) => ["class_cancelled", "cancelled", "late_cancelled"].includes(String(b["state"])))).toBe(true);
  });
  it("gives an instructor who is coming, and nobody to add", async () => {
    const { page } = await openStaff("session", "anna", { rest: FULL });
    expect(textOf(page)).toContain("Who's coming");
    for (const name of [/Walk-in/, /Add someone/, /Substitute/, /^More for/]) expect(has(page, name)).toBe(false);
    expect(textOf(page)).not.toMatch(/@example/);
  });
  it("is not there for somebody at another location", async () => {
    expect(textOf((await openStaff("session", "emre", { rest: FULL })).page)).toContain("not at one of your locations");
  });
  it("says so where Adminium has no booking door, and offers no button that pretends", async () => {
    const { page } = await openStaff("session", "mia", { rest: LATER, without: ["book", "list", "pass"] });
    await press(control(page, "Walk-in"));
    expect(textOf(dialog())).toContain("Booking here needs a newer Adminium.");
    expect(has(dialog(), /Book/)).toBe(false);
  });
});
