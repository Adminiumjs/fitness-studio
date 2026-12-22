/** The sample studio answers as the studio's rules say, on the people and classes the boards draw. */
import { describe, expect, it } from "vitest";

import { formatFor } from "../i18n/format.ts";
import { Late, Refused, TooMany } from "./port.ts";
import { SampleWorld } from "./sample-world.ts";

const as = (who: string | null, more = {}) => new SampleWorld({ as: who, ...more });
const f = formatFor("en-US", "Europe/Berlin", "EUR");
const why = async (p: Promise<unknown>) => p.then(() => "nothing", (e: unknown) => (e instanceof Refused ? e.refusal.why : String(e)));

describe("who may book, and with what", () => {
  it("Lena uses one of the seven left of her Ten Classes, and picks a reformer", async () => {
    const a = await as("lena").mayBook("s1017-1000-ref", null);
    expect(a.may).toBe("book");
    expect(a.holdings).toMatchObject([{ way: "pack", name: "Ten Classes", left: 7, until: "2027-10-14", late: { kind: "credit" } }]);
    expect(a.spots!.filter((s) => s.state === "free").map((s) => s.name)).toEqual(["R1", "R2", "R5"]);
    expect(a.spots!.find((s) => s.state === "off")).toMatchObject({ name: "R3", backOn: "2026-10-19" });
    expect(f.when(a.cancel.until!)).toBe("Fri 16 Oct, 22:00");
  });
  it("Daniel's membership covers it; a late cancel may cost the flat fee", async () => {
    expect((await as("daniel").mayBook("s1017-0900-ref", null)).holdings).toMatchObject([{ way: "membership", name: "Unlimited 12", used: { of: null, per: "week" }, late: { kind: "fee", amount: 10 } }]);
  });
  it("Tim, new here, signs the rules and may buy the intro offer or one class", async () => {
    const a = await as("tim").mayBook("s1015-1900-alster", null);
    expect(a.rules?.version).toBe(3);
    expect(a.buy).toMatchObject({ intro: { name: "Three for €39", price: 39 }, dropIn: { price: 26 } });
  });
  it("each refusal in its own words", async () => {
    const refusal = async (who: string, session: string, forId: string | null = null) => (await as(who).mayBook(session, forId)).refusal;
    expect(await refusal("yusuf", "s1015-1900-alster")).toMatchObject({ why: "blocked" });
    expect(await refusal("hannah", "s1015-1900-alster")).toMatchObject({ why: "scheduled", startsOn: "2026-10-28" });
    expect(await refusal("daniel", "s1015-1800-ref")).toEqual({ why: "full" });
    expect(await refusal("lena", "s1019-1800-ref")).toMatchObject({ why: "not-open" });
    expect(await refusal("anke-hartmann", "s1017-1000-alster", "finn-hartmann")).toMatchObject({ why: "age", from: 6, to: 9, age: 10 });
    expect(await refusal("lena", "s1017-0900-ref")).toMatchObject({ why: "same-time", title: "Mat Pilates" });
    expect(await refusal("moritz-engel", "s1015-1900-alster")).toMatchObject({ why: "owes", amount: 92 });
  });
  it("a teenager spends what was bought for them, and is sold nothing", async () => {
    const a = await as("lotta").mayBook("s1016-1800-alster", null);
    expect(a.holdings).toMatchObject([{ way: "pack", name: "Five Classes", left: 3 }]);
    expect(a.buy).toEqual({ intro: null, dropIn: null });
  });
  it("nobody books for a stranger's child", async () => {
    expect(await why(as("lena").mayBook("s1017-1000-alster", "paula"))).toBe("ask");
  });
});

describe("booking and cancelling", () => {
  it("takes the place, the spot and one class; a cancel in time gives all three back", async () => {
    const w = as("lena");
    const done = await w.book({ sessionId: "s1017-1000-ref", forId: null, with: { holding: "v002" }, spotId: "R2", price: null, key: "k" });
    expect(done).toMatchObject({ kind: "booked", booking: { spot: "R2", used: "Ten Classes", state: "booked" } });
    expect((await w.wallet()).packs.find((p) => p.id === "v002")!.left).toBe(6);
    const booking = (await w.bookings()).find((b) => b.sessionId === "s1017-1000-ref")!;
    const answer = await w.mayCancel(booking);
    expect(answer.outcome).toBe("free");
    await w.cancel(booking, answer, false);
    expect((await w.wallet()).packs.find((p) => p.id === "v002")!.left).toBe(7);
  });
  it("nothing is cancelled when the free time ran out while the sheet was open", async () => {
    const w = as("lena");
    const booking = (await w.bookings()).find((b) => b.sessionId === "s1018-1000-ref")!;
    const read = await w.mayCancel(booking);
    w.setNow("2026-10-18T06:00:00Z");
    await expect(w.cancel(booking, read, false)).rejects.toBeInstanceOf(Late);
    expect((await w.bookings()).find((b) => b.id === booking.id)!.state).toBe("booked");
  });
  it("a place given up while somebody who holds something waits costs nothing, and they are booked onto it", async () => {
    const w = as("svenja-paulsen");
    const booking = (await w.bookings()).find((b) => b.sessionId === "s1015-1800-ref")!;
    const answer = await w.mayCancel(booking);
    expect(answer.outcome).toBe("late-fee");
    await w.cancel(booking, answer, false);
    w.signInAs("lena");
    expect((await w.bookings()).find((b) => b.sessionId === "s1015-1800-ref")).toMatchObject({ spot: "R7", promoted: true, state: "booked" });
    expect((await w.wallet()).packs.find((p) => p.id === "v002")!.left).toBe(6);
  });
  it("an offered place is Leonie's until 16:10 and nobody's after", async () => {
    const w = as("leonie");
    expect(await w.offer("s1016-1800-ref")).toMatchObject({ state: "open", spot: "R8", dropIn: { price: 34 } });
    w.setNow("2026-10-15T14:11:00Z");
    expect(await w.takeOffer("s1016-1800-ref")).toEqual({ kind: "late" });
  });
});

describe("money, as Adminium would answer it", () => {
  it("what a plan costs over its minimum term, and when it starts", async () => {
    const w = as("tim");
    const plan = (await w.prices()).plans.find((p) => p.id === "unlimited-12")!;
    expect(plan.minimumTotal).toBe(1467);
    const terms = (await w.joinTerms({ what: { plan: plan.id }, forId: null }))!;
    expect(terms.later).toMatchObject({ startsOn: "2026-10-30", minimumEnds: "2027-10-29", firstCharge: { amount: 158, on: "2026-10-30" } });
    expect(terms.early.startsOn).toBe("2026-10-15");
  });
  it("a pause runs from the next renewal, and the minimum term stays where it is", async () => {
    expect(await as("felipe").mayPause("m008")).toMatchObject({ startsOn: "2026-11-12", left: 2, fee: 15, lengths: [{ until: "2026-12-11", minimumEnds: "2027-10-11" }, { until: "2027-01-11", minimumEnds: "2027-10-11" }] });
  });
  it("only whoever pays may do anything with a membership", async () => {
    const jana = await as("jana").wallet();
    expect(jana.memberships.find((m) => m.id === "m003")).toMatchObject({ forName: "Paula", plan: "Kids Dance" });
    expect(jana.memberships.find((m) => m.id === "m003")!.actions).toContain("cancel");
    const lotta = await as("lotta").wallet();
    expect(lotta.memberships).toEqual([]);
    expect(lotta.packs).toMatchObject([{ name: "Five Classes", from: "Jana", left: 3, withdrawUntil: null }]);
  });
  it("no health answer is in the sample", async () => {
    expect((await as("lena").account()).health).toMatchObject({ given: null });
  });
});

describe("until when the list books", () => {
  it("a class in the evening: two hours before it", async () => {
    const [w] = await as("lena").waiting();
    expect(w).toMatchObject({ sessionId: "s1015-1800-ref", cutoffAt: "2026-10-15T14:00:00.000Z" });
  });
  it("one at seven in the morning: ten the evening before, since nobody is booked asleep and marked for it", async () => {
    const w = as("lena");
    const early = (await w.sessions("2026-10-16", "2026-10-23")).find((s) => s.startsAt.endsWith("T05:00:00.000Z") && s.listOn)!;
    w.waits.push({ id: "early", session: early.id, person: "lena", joinedAt: "2026-10-15T10:00:00Z", state: "waiting", offeredAt: null, offerUntil: null, spot: null });
    const cutoff = (await w.waiting()).find((x) => x.id === "early")!.cutoffAt!;
    expect(Date.parse(early.startsAt) - Date.parse(cutoff)).toBe(9 * 3_600_000);
  });
});
describe("a membership's months", () => {
  it("run from its own start day, and say when the next begins", async () => {
    const w = as("ella");
    const m = w.memberships.find((x) => x.member === "ella")!;
    m.start = "2026-04-20";
    const inMonth = (await w.sessions("2026-10-16", "2026-10-25")).filter((s) => s.locationId === "L2" || s.locationId === "L1");
    const [before, after_] = [inMonth.find((s) => s.startsAt < "2026-10-18")!, inMonth.find((s) => s.startsAt > "2026-10-21")!];
    for (let i = 0; i < 8; i += 1) w.made.push({ id: `x${String(i)}`, session: before.id, person: "nobody", way: "membership", with: m.id, by: "ella", spot: null, state: "attended", desk: true, promoted: false, refilled: false });
    const full = await w.mayBook(inMonth.find((s) => s.startsAt < "2026-10-18" && s.id !== before.id && s.free > 0)!.id, null);
    expect(full.refusal).toEqual({ why: "limit", per: "month", of: 8, again: "2026-10-20" });
    expect((await w.mayBook(after_.id, null)).holdings[0]?.used).toMatchObject({ count: 0, of: 8 });
  });
});

describe("a sign-in for a child", () => {
  it("is taken back while nobody used it, and no more than five are sent a day", async () => {
    const jana = as("jana");
    const child = (await jana.me())!.children.find((c) => c.login.state === "none")!;
    await jana.inviteTeen(child.id, "somebody@example.com");
    expect((await jana.me())!.children.find((c) => c.id === child.id)!.login).toMatchObject({ state: "invited" });
    await jana.takeBackLogin(child.id);
    expect((await jana.me())!.children.find((c) => c.id === child.id)!.login).toEqual({ state: "none" });
    for (let n = 0; n < 4; n += 1) await jana.inviteTeen(child.id, "somebody@example.com");
    await expect(jana.inviteTeen(child.id, "somebody@example.com")).rejects.toBeInstanceOf(TooMany);
  });
});
