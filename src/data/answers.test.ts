/** Adminium's booking sheet, read into what the book sheet draws. The shapes are the door's own, as it publishes them. */
import { describe, expect, it } from "vitest";

import { answerOf, cancelOf, refusalOf, refusedWith, uncounted, type Around, type Sheet, type SheetBooking } from "./answers.ts";
import type { House, Session } from "./port.ts";
import { DoorError } from "./raw.ts";

const session: Session = { id: "412", typeId: "3", title: "Reformer Strong", locationId: "1", roomId: "1", instructorId: "2", sub: false, startsAt: "2026-10-17T08:00:00Z", endsAt: "2026-10-17T08:50:00Z", state: "planned", places: 10, free: 3, waiting: 0, listOn: true, opensAt: null, membersOpenAt: null, cancelUntil: "2026-10-16T20:00:00Z", listCutoffAt: "2026-10-17T06:00:00Z" };
const house: House = { locations: [], rooms: [{ id: "1", locationId: "1", name: "Reformer Room", pickSpot: true, spotKind: "reformer" }], types: [{ id: "3", name: "Reformer Strong", kind: "class", level: null, minutes: 50, icon: null, picture: null, about: null, bring: null, ageFrom: null, ageTo: null, dropIn: { name: "Reformer drop-in", price: 34 } }], instructors: [], closures: [] };
const around: Around = {
  intro: null,
  session, house, age: null, now: Date.parse("2026-10-15T13:40:00Z"), rules: { version: 4, body: "Wear socks.", publishedAt: "" },
  other: (id) => (id === "77" ? { ...session, id: "77", title: "Mat Pilates" } : null), spots: [2, 3, 7].map((n) => ({ id: `s${String(n)}`, name: `R${String(n)}`, row: 1, col: n, kind: "reformer" as const })),
};
const single = { way: "single" as const, id: null, price: "34.00", canBook: true };
const starts = { way: "membership" as const, id: "9", name: "Unlimited", canBook: false, reason: "starts", params: { at: "2026-10-27T00:00:00Z" } };
const sheet: Sheet = {
  session: "412", state: "open", opensAt: null, refusal: null, booking: null, back: null,
  ways: [
    { way: "membership", id: "12", name: "Eight a Month", used: { per: "month", count: 5, of: 8, resets: "2026-11-09" }, canBook: true },
    { way: "pack", id: "88", name: "Ten Classes", left: 7, of: 10, until: "2027-10-14", canBook: true },
    starts, single,
  ],
  rules: { signed: true }, spots: { taken: ["s2"], out: [{ id: "s3", until: "2026-10-18" }] }, cancel: { freeUntil: "2026-10-16T20:00:00Z", fee: "10.00" }, buys: "yes",
};

describe("the sheet", () => {
  it("keeps Adminium's order, says what each holding uses, and what a late cancel costs with it", () => {
    const a = answerOf(sheet, around, null, "d1");
    expect(a.may).toBe("book");
    expect(a.holdings).toEqual([
      { key: "12", way: "membership", name: "Eight a Month", left: null, until: null, used: { count: 5, of: 8, per: "month" }, late: { kind: "fee", amount: 10 } },
      { key: "88", way: "pack", name: "Ten Classes", left: 7, until: "2027-10-14", used: null, late: { kind: "credit" } },
    ]);
    expect(a.refusal).toBeNull();
    expect(a.cancel).toEqual({ until: "2026-10-16T20:00:00Z", free: true });
  });
  it("shows a spot taken, never by whom, and one out of order until the day it is back", () => {
    expect(answerOf(sheet, around, null, "d1").spots!.map((s) => [s.name, s.state, s.backOn])).toEqual([["R2", "taken", null], ["R3", "off", "2026-10-19"], ["R7", "free", null]]);
  });
  it("offers a single class only where nothing covers it, and nothing to somebody who may not buy", () => {
    expect(answerOf({ ...sheet, ways: [single] }, around, null, "d1").buy.dropIn).toMatchObject({ id: "d1", price: 34 });
    expect(answerOf({ ...sheet, ways: [{ ...single, canBook: false, reason: "minor" }], buys: "no" }, around, null, "d1")).toMatchObject({ may: "no", refusal: { why: "ask" }, buy: { intro: null, dropIn: null }, askBorn: false });
  });
  it("asks for the date of birth where buying hangs on it, and not where something held covers the class", () => {
    const unknown = { ...single, canBook: false, reason: "age-unknown" };
    expect(answerOf({ ...sheet, ways: [unknown], buys: "ask-born" }, around, null, "d1")).toMatchObject({ may: "book", askBorn: true, buy: { dropIn: null } });
    expect(answerOf({ ...sheet, ways: [sheet.ways[1]!, unknown], buys: "ask-born" }, around, null, "d1").askBorn).toBe(false);
  });
  it("says when a membership of theirs starts, beside what can be bought until then", () => {
    expect(answerOf({ ...sheet, ways: [starts, single] }, around, null, "d1")).toMatchObject({ may: "book", refusal: { why: "scheduled", plan: "Unlimited", startsOn: "2026-10-27" }, buy: { dropIn: { price: 34 } } });
  });
  it("a full class with a list open can be waited for until its honest end; without one it can't", () => {
    const full: Sheet = { ...sheet, state: "full", refusal: { reason: "full", params: {} }, ways: [], list: { on: true, until: "2026-10-16T20:00:00Z", waiting: 0, me: null, uses: null } };
    expect(answerOf(full, around, null, null)).toMatchObject({ may: "wait", refusal: { why: "full" }, list: { waiting: 0, position: 1, cutoffAt: "2026-10-16T20:00:00Z" } });
    expect(answerOf({ ...full, list: null }, around, null, null)).toMatchObject({ may: "no", refusal: { why: "full" } });
    // Offered to buy only once their age is known, so it is asked before they wait.
    const unknown = { ...single, canBook: false, reason: "age-unknown" };
    expect(answerOf({ ...full, ways: [unknown], buys: "ask-born" }, around, null, "d1")).toMatchObject({ may: "wait", askBorn: true });
    expect(answerOf({ ...full, ways: [sheet.ways[1]!, unknown], buys: "ask-born" }, around, null, "d1")).toMatchObject({ may: "wait", askBorn: false });
  });
  it("a late cancel whose pack was given back can't be taken back, and says why", () => {
    for (const reason of ["pack", "ends"]) expect(answerOf({ ...sheet, refusal: { reason, params: {} }, back: { way: "pack" } }, around, null, "d1")).toMatchObject({ may: "no", refusal: { why: "gone" } });
  });
  it("house rules not signed come first, with the text to sign", () => {
    expect(answerOf({ ...sheet, rules: { signed: false }, refusal: { reason: "rules", params: {} }, ways: [] }, around, null, "d1")).toMatchObject({ may: "book", refusal: null, rules: { version: 4 } });
  });
});

describe("a refusal", () => {
  it("in the page's words", () => {
    const of = (reason: string, params: Record<string, unknown> = {}) => refusalOf({ reason, params }, around);
    expect(of("blocked", { until: "2026-10-18T22:00:00Z" })).toEqual({ why: "blocked", until: "2026-10-18T22:00:00Z" });
    expect(of("overlap", { session: "77" })).toMatchObject({ why: "same-time", title: "Mat Pilates", room: "Reformer Room" });
    expect(of("month", { of: 8, resets: "2026-11-09" })).toEqual({ why: "limit", per: "month", of: 8, again: "2026-11-09" });
    expect(of("owes")).toEqual({ why: "owes", amount: null });
    expect(of("age-unknown")).toEqual({ why: "born" });
    // Paid a second ago: the same press works in a moment, so nobody is sent to the studio for it.
    expect(of("paying")).toEqual({ why: "paying" });
  });
  it("one the page has no words for says to ask the studio, never that it worked", () => {
    expect(refusalOf({ reason: "something-new", params: {} }, around)).toEqual({ why: "ask" });
  });
  it("read from the error of a press, with what goes with the word", () => {
    expect(refusedWith(new DoorError(409, "PUBLIC_BOOK_REFUSED", "", { reason: "month", of: 8 }))).toEqual({ reason: "month", params: { of: 8 } });
    expect(refusedWith(new DoorError(409, "PUBLIC_SLOT_BUSY", "", {}))).toBeNull();
  });
});

describe("a cancel", () => {
  const none = { kind: null, mark: false, fee: null };
  const with_ = (more: Partial<SheetBooking>, lateFee: number | null = null) => cancelOf({ ...sheet, booking: { id: "1", state: "booked", way: "pack", name: "Ten Classes", spot: "s7", freeUntil: "2026-10-16T20:00:00Z", late: true, loses: none, ...more } }, lateFee)!;
  it("free, or late with exactly what is lost", () => {
    expect(with_({ late: false }).outcome).toBe("free");
    expect(with_({ loses: { ...none, kind: "credit" } })).toMatchObject({ outcome: "late-credit", used: "Ten Classes", excusable: false });
    expect(with_({ way: "membership", loses: { kind: "count", mark: true, fee: "10.00" } }, 10)).toMatchObject({ outcome: "late-fee", fee: 10, excusable: true });
    expect(with_({ way: "single", loses: { ...none, kind: "price" } }).outcome).toBe("late-price");
  });
  it("the flat fee is the booking's own, whatever the class says by now", () => {
    const raised = { way: "membership" as const, loses: { kind: "count" as const, mark: true, fee: "10.00" } };
    expect(with_(raised, 5)).toMatchObject({ outcome: "late-fee", fee: 5 });
    // Told of none when they booked.
    expect(with_(raised, null)).toMatchObject({ outcome: "late-nothing", fee: null });
    expect(with_({ ...raised, late: false }, 5).fee).toBeNull();
  });
  it("nothing to cancel is no answer", () => {
    expect(cancelOf(sheet, null)).toBeNull();
  });
});

describe("packs Offers does not name", () => {
  const pack = (id: string, classes: number, boughtAt: string, whose = "lena") => ({ id, for: whose, classes, boughtAt });
  it("are used up where as many classes were booked, the oldest first", () => {
    const two = [pack("ten", 10, "2026-10-07"), pack("three", 3, "2026-09-11")];
    expect([...uncounted(two, new Map([["lena", 13]]))]).toEqual([]);
    expect([...uncounted(two, new Map([["lena", 3]]))]).toEqual(["ten"]);
    expect([...uncounted(two, new Map([["lena", 1]]))].sort()).toEqual(["ten", "three"]);
  });
  it("are each person's own, and somebody whose bookings can't be read has used theirs", () => {
    expect([...uncounted([pack("a", 5, "2026-10-01"), pack("b", 5, "2026-10-01", "lotta")], new Map([["lena", 5], ["lotta", 0]]))]).toEqual(["b"]);
    expect([...uncounted([pack("a", 5, "2026-10-01")], new Map())]).toEqual([]);
  });
});
