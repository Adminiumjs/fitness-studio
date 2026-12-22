// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, field, has, press, settle, textOf, type } from "../../testing/render.tsx";
import { staff } from "../../staff/state.ts";
import { openStaff } from "../../testing/staff.tsx";
import { marksToLift } from "./members/LiftBlock.tsx";

afterEach(clean);

describe("the member list", () => {
  it("is the front desk's own location's people, and says so where it may not read what somebody holds", async () => {
    const { page } = await openStaff("members", "mia");
    expect(textOf(page)).toContain("of 103");
    expect(textOf(page)).toMatch(/Ahmed Saleh.*kept at Winterhude/);
    expect(has(page, /^Requests/)).toBe(false);
    expect(textOf((await openStaff("members", "katrin")).page)).toContain("of 160");
  });
  it("has the lists of whom to look after", async () => {
    expect(textOf((await openStaff("members", "katrin", { rest: "lapsed" })).page)).toContain("Paulina Wendt");
    expect(textOf((await openStaff("members", "mia", { rest: "blocked" })).page)).toContain("Blocked until Mon 19 Oct");
    expect(textOf((await openStaff("members", "mia", { rest: "scheduled" })).page)).toMatch(/Hannah Graf.*Starts Wed 28 Oct/);
    expect(textOf((await openStaff("members", "emre", { rest: "owes" })).page)).toContain("Moritz Engel");
  });
  it("looks through the whole studio for an exact address only", async () => {
    const { page } = await openStaff("members", "mia");
    await type(field(page, "Name, or an exact e-mail"), "moritz.engel@example.com");
    await press(control(page, "Look through the whole studio"));
    expect(textOf(page)).toContain("Their record is at another location.");
    expect(has(page, "Moritz Engel")).toBe(false);
  });
  it("adds a person", async () => {
    const { page, port } = await openStaff("members", "mia");
    await press(control(page, "Add a person"));
    await type(field(dialog(), "Name"), "Ada Example");
    await type(field(dialog(), "E-mail"), "ada@example.com");
    await press(control(dialog(), "Save"));
    expect((await port.rows("people", { where: [{ column: "email", op: "eq", value: "ada@example.com" }] }))[0]).toMatchObject({ made_by: "desk", home_location_id: "L1" });
    expect(textOf(page)).toContain("Member record");
  });
});

describe("a member's record", () => {
  it("shows what they hold, their marks and fees, and never a reason", async () => {
    const { page } = await openStaff("member", "mia", { rest: "marco" });
    for (const words of ["Unlimited 12", "minimum term to 19 Apr 2027", "counting: 2", "Can be waived until Fri 16 Oct, 07:50", "Called: overslept", "No health details here."]) expect(textOf(page), words).toContain(words);
    const peter = textOf((await openStaff("member", "mia", { rest: "peter" })).page);
    expect(peter).toContain("A request is waiting for the owner.");
    expect(peter).not.toMatch(/no longer train|certificate/);
  });
  it("lifts as many marks as it takes, and says how many", async () => {
    const at = (day: string) => ({ id: day, counts: 1, created_at: `${day}T10:00:00Z` });
    const now = Date.parse("2026-10-15T13:40:00Z");
    expect(marksToLift([at("2026-10-01"), at("2026-10-05"), at("2026-10-10"), at("2026-10-12")], 3, 30, now).map((x) => x["id"])).toEqual(["2026-10-12", "2026-10-10"]);
    const { page, port } = await openStaff("member", "mia", { rest: "yusuf" });
    await press(control(page, "Let them book again"));
    expect(textOf(dialog())).toContain("as many as it takes: 1");
    await press(control(dialog(), "Let them book again"));
    expect((await port.rows("people", { where: [{ column: "id", op: "eq", value: "yusuf" }] }))[0]!["blocked_until"]).toBeNull();
    expect(textOf(page)).not.toContain("Blocked until");
  });
  it("records a cancellation by letter: an ordinary one ends it, a serious one waits for the owner", async () => {
    const { page } = await openStaff("member", "mia", { rest: "marco" });
    await press(control(page, "Record a cancellation received by letter"));
    await press(control(dialog(), "Record it"));
    expect(textOf(page)).toContain("Ends Mon 19 Apr 2027.");
    const daniel = await openStaff("member", "mia", { rest: "daniel" });
    await press(control(daniel.page, "Record a cancellation received by letter"));
    await press(field(dialog(), /For a serious reason/));
    expect((control(dialog(), "Record it") as HTMLButtonElement).disabled).toBe(true);
    await type(field(dialog(), "What the letter gives as the reason"), "Moving to another city.");
    await press(control(dialog(), "Record it"));
    expect(textOf(daniel.page)).toContain("A request is waiting for the owner.");
    expect(textOf(daniel.page)).not.toContain("Moving to another city");
  });
  it("shows a guardian's children, and adds one with how it was checked", async () => {
    const { page, port } = await openStaff("member", "jonas", { rest: "marco" });
    await press(control(page, "Add a child"));
    await type(field(dialog(), "Name"), "Nico Ruiz");
    await type(field(dialog(), "Date of birth"), "2018-03-04");
    expect((control(dialog(), "Add the child") as HTMLButtonElement).disabled).toBe(true);
    await type(field(dialog(), "How you checked that they may"), "Both were at the desk.");
    await press(control(dialog(), "Add the child"));
    expect(textOf(page)).toMatch(/Nico Ruiz.*8 years/);
    expect((await port.rows("guardian_links", { where: [{ column: "guardian_id", op: "eq", value: "marco" }] }))[0]).toMatchObject({ state: "invited", desk_confirmed_by: "Jonas Brandt" });
  });
  it("books a private, and says who is busy", async () => {
    const { page, port } = await openStaff("member", "mia", { rest: "daniel" });
    await press(control(page, "Book a private"));
    await type(field(dialog(), "Day"), "2026-10-16");
    await type(field(dialog(), "Starts"), "18:00");
    expect(textOf(dialog())).toMatch(/Reformer Strong is in this room then/);
    await type(field(dialog(), "Starts"), "12:00");
    expect(textOf(dialog())).toContain("look free then");
    await press(control(dialog(), "Book and send the pay link"));
    const made = (await port.rows("sessions", { where: [{ column: "starts_at", op: "eq", value: "2026-10-16T10:00:00.000Z" }] }))[0]!;
    expect(made).toMatchObject({ kind: "private", places: 1, booked: 1 });
  });
  it("leaves no class behind when the private can't be booked", async () => {
    const { page, port } = await openStaff("member", "mia", { rest: "yusuf" });
    await press(control(page, "Book a private"));
    await type(field(dialog(), "Starts"), "12:00");
    await press(control(dialog(), "Book and send the pay link"));
    expect(textOf(dialog())).toContain("Booking is paused after late cancels or missed classes.");
    expect((await port.rows("sessions", { where: [{ column: "kind", op: "eq", value: "private" }, { column: "starts_at", op: "eq", value: "2026-10-16T10:00:00.000Z" }] })).every((s) => s["state"] === "cancelled")).toBe(true);
  });
  it("offers a purchase link only where Adminium can send one", async () => {
    const { page } = await openStaff("member", "mia", { rest: "tim", without: ["sell"] });
    await press(control(page, "Send a purchase link"));
    expect(textOf(dialog())).toContain("Preparing a purchase here needs a newer Adminium.");
    expect(has(dialog(), /Send it/)).toBe(false);
  });
});

describe("what waits for the owner alone", () => {
  it("a request for a serious reason: read, proof opened, decided", async () => {
    const { page } = await openStaff("members", "katrin", { rest: "requests" });
    await press(control(page, "Read and decide"));
    expect(textOf(dialog())).toContain("I can no longer train for the long term.");
    expect(textOf(dialog())).toContain("The file is deleted when you decide.");
    await press(control(dialog(), "Refuse…"));
    expect((control(dialog(), "Refuse") as HTMLButtonElement).disabled).toBe(true);
    await type(field(dialog(), "What you tell them"), "The minimum term stands.");
    await press(control(dialog(), "Refuse"));
    expect(textOf(page)).toContain("No request is waiting.");
    expect(textOf(page)).toContain("Refused");
  });
  it("nobody else gets there by its address", async () => {
    for (const as of ["jonas", "mia"]) expect(textOf((await openStaff("members", as, { rest: "requests" })).page)).not.toContain("Requests for a serious reason");
  });
  it("a withdrawal sent without signing in: found by its address, taken back, ticked off", async () => {
    const { page, port } = await openStaff("members", "katrin", { rest: "withdrawals" });
    await press(control(page, "Open"));
    expect(textOf(dialog())).toContain("This address is Kira Dittmer's.");
    await press(field(dialog(), /Three for/));
    expect(textOf(dialog())).toContain("To give back: €26.00. Classes used: 1 of 3.");
    await press(control(dialog(), "Take the pack back"));
    expect(textOf(dialog())).toContain("The pack is taken back already.");
    await press(control(dialog(), "It is dealt with"));
    expect((await port.rows("withdrawal_notices"))[0]).toMatchObject({ checked: true });
    expect(textOf(page)).toContain("None is waiting.");
  });
});

it("a pack whose payment came back is said to be over, with what to do", async () => {
  const { port } = await openStaff("members", "katrin");
  const person = (await port.rows("people")).find((p) => p["name"] === "Ahmed Saleh")!;
  const [product] = await port.rows("pack_products");
  const order = await port.create("orders", { person_id: person["id"], state: "returned", channel: "online" });
  await port.create("order_lines", { order_id: order["id"], kind: "pack", pack_product_id: product!["id"], name: "Ten Classes" });
  staff.set({ view: "member", rest: String(person["id"]), version: staff.get().version + 1 });
  await settle();
  expect(textOf(document.body)).toContain("Ten Classes: the payment came back, so this pack is void. Its order can’t be paid again. Sell a new one.");
});
