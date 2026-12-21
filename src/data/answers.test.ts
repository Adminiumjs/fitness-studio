/** Adminium's booking sheet, read into what the book sheet draws. The shapes are the door's own, as it publishes them. */
import { describe, expect, it } from "vitest";

import { answerOf, cancelOf, refusalOf, type Around, type Sheet } from "./answers.ts";
import type { House, Session } from "./port.ts";

const session: Session = { id: "412", typeId: "3", title: "Reformer Strong", locationId: "1", roomId: "1", instructorId: "2", sub: false, startsAt: "2026-10-17T08:00:00Z", endsAt: "2026-10-17T08:50:00Z", state: "planned", places: 10, free: 3, waiting: 0, listOn: true, opensAt: null, membersOpenAt: null, cancelUntil: "2026-10-16T20:00:00Z", listCutoffAt: "2026-10-17T06:00:00Z" };
const house: House = { locations: [], rooms: [{ id: "1", locationId: "1", name: "Reformer Room", pickSpot: true, spotKind: "reformer" }], types: [{ id: "3", name: "Reformer Strong", kind: "class", level: null, minutes: 50, icon: null, about: null, bring: null, ageFrom: null, ageTo: null, dropIn: { name: "Reformer drop-in", price: 34 } }], instructors: [], closures: [] };
const around: Around = {
  session, house, age: null, now: Date.parse("2026-10-15T13:40:00Z"), intro: { id: "9", name: "Three for €39", description: null, price: 39, classes: 3, validDays: 92, covers: null, locations: null, intro: true }, rules: { version: 4, body: "Wear socks.", publishedAt: "" },
  other: (id) => (id === "77" ? { ...session, id: "77", title: "Mat Pilates" } : null), spots: [2, 3, 7].map((n) => ({ id: `s${String(n)}`, number: n, name: `R${String(n)}`, row: 1, col: n, kind: "reformer" as const })),
};
const sheet: Sheet = {
  session: "412", state: "open", opensAt: null, refusal: null, booking: null, back: null,
  ways: [
    { way: "pack", id: "88", name: "Ten Classes", left: 7, of: 10, until: "2027-10-14", uses: 1, canBook: true },
    { way: "membership", id: "12", name: "Eight a Month", limit: { per: "month", of: 8, left: 3, resets: "2026-11-01" }, canBook: true },
    { way: "membership", id: "9", name: "Unlimited", canBook: false, reason: "starts", at: "2026-10-27" },
    { way: "single", price: "34.00", currency: "EUR", canBook: true },
  ],
  newcomer: false, rules: { signed: true, id: "3", version: 4 }, spots: { taken: [2], out: [{ number: 3, until: "2026-10-19" }], mine: null }, cancelRule: { freeUntil: "2026-10-16T20:00:00Z", fee: "10.00" },
  list: { on: true, cutoff: "2026-10-17T06:00:00Z", waiting: 0, position: null, uses: null, offer: null }, for: { minor: false, mayBuy: true },
};

describe("the sheet", () => {
  it("keeps Adminium's order, says what each holding uses, and what a late cancel costs with it", () => {
    const a = answerOf(sheet, around, null, "d1");
    expect(a.may).toBe("book");
    expect(a.holdings).toEqual([
      { key: "88", way: "pack", name: "Ten Classes", left: 7, until: "2027-10-14", used: null, late: { kind: "credit" } },
      { key: "12", way: "membership", name: "Eight a Month", left: null, until: null, used: { count: 5, of: 8, per: "month" }, late: { kind: "fee", amount: 10 } },
    ]);
    expect(a.refusal).toBeNull();
    expect(a.cancel).toEqual({ until: "2026-10-16T20:00:00Z", free: true });
  });
  it("shows a spot taken, never by whom, and one out of order until its day", () => {
    expect(answerOf(sheet, around, null, "d1").spots!.map((s) => [s.name, s.state, s.backOn])).toEqual([["R2", "taken", null], ["R3", "off", "2026-10-19"], ["R7", "free", null]]);
  });
  it("offers a purchase only where nothing covers the class, and the intro offer to a newcomer alone", () => {
    const single = { ...sheet, ways: sheet.ways.slice(3), newcomer: true };
    expect(answerOf(single, around, null, "d1").buy).toMatchObject({ intro: { id: "9" }, dropIn: { id: "d1", price: 34 } });
    expect(answerOf({ ...single, newcomer: false }, around, null, "d1").buy.intro).toBeNull();
    // Somebody whose guardian pays buys nothing.
    expect(answerOf({ ...single, for: { minor: true, mayBuy: false } }, around, null, "d1").buy).toEqual({ intro: null, dropIn: null });
  });
  it("says when a membership of theirs starts, beside what can be bought until then", () => {
    const a = answerOf({ ...sheet, ways: sheet.ways.slice(2) }, around, null, "d1");
    expect(a).toMatchObject({ may: "book", refusal: { why: "scheduled", plan: "Unlimited", startsOn: "2026-10-27" }, buy: { dropIn: { price: 34 } } });
  });
  it("a full class with a list open can be waited for; without one it can't", () => {
    const full: Sheet = { ...sheet, state: "full", refusal: { reason: "full" }, ways: [] };
    expect(answerOf(full, around, null, null)).toMatchObject({ may: "wait", refusal: { why: "full" }, list: { waiting: 0, position: 1 } });
    expect(answerOf({ ...full, list: null }, around, null, null)).toMatchObject({ may: "no", refusal: { why: "full" } });
  });
  it("house rules not signed come with the text to sign", () => {
    expect(answerOf({ ...sheet, rules: { signed: false, id: "3", version: 4 } }, around, null, "d1").rules?.version).toBe(4);
  });
});

describe("a refusal", () => {
  it("in the page's words", () => {
    const of = (r: Sheet["refusal"]) => refusalOf(r!, around);
    expect(of({ reason: "blocked", until: "2026-10-18T22:00:00Z" })).toEqual({ why: "blocked", until: "2026-10-18T22:00:00Z" });
    expect(of({ reason: "overlap", session: "77" })).toMatchObject({ why: "same-time", title: "Mat Pilates", room: "Reformer Room" });
    expect(of({ reason: "month", of: 8, resets: "2026-11-01" })).toEqual({ why: "limit", per: "month", of: 8, again: "2026-11-01" });
  });
  it("one the page has no words for says to ask the studio, never that it worked", () => {
    expect(refusalOf({ reason: "something-new" }, around)).toEqual({ why: "ask" });
  });
});

describe("a cancel", () => {
  const with_ = (cancel: NonNullable<Sheet["booking"]>["cancel"], way: "pack" | "membership" | "single" = "pack") => cancelOf({ ...sheet, booking: { id: "1", state: "booked", way, spot: 7, cancel } }, "Ten Classes")!;
  it("free, or late with exactly what is lost", () => {
    expect(with_({ freeUntil: "2026-10-16T20:00:00Z", late: false, loses: null }).outcome).toBe("free");
    expect(with_({ freeUntil: null, late: true, loses: { kind: "credit" } }).outcome).toBe("late-credit");
    expect(with_({ freeUntil: null, late: true, loses: { kind: "count", mark: true, fee: "10.00" } }, "membership")).toMatchObject({ outcome: "late-fee", fee: 10, excusable: true });
    expect(with_({ freeUntil: null, late: true, loses: { kind: "price" } }, "single").outcome).toBe("late-price");
  });
  it("nothing to cancel is no answer", () => {
    expect(cancelOf(sheet, null)).toBeNull();
  });
});
