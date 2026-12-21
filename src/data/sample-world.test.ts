/** The sample studio answers as the studio's rules say, on the people and classes the boards draw. */
import { describe, expect, it } from "vitest";

import { formatFor } from "../i18n/format.ts";
import { Late, Refused } from "./port.ts";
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
    expect(await refusal("hannah", "s1015-1900-alster")).toMatchObject({ why: "scheduled", startsOn: "2026-10-27" });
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
    const done = await w.book({ sessionId: "s1017-1000-ref", forId: null, with: { holding: "v002" }, spotId: "R2", key: "k" });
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
    expect(answer.outcome).toBe("list-takes-it");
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
    expect(terms.later).toMatchObject({ startsOn: "2026-10-29", minimumEnds: "2027-10-28", firstCharge: { amount: 158, on: "2026-10-29" } });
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
    expect((await as("lena").account()).health).toEqual({ given: null });
  });
});
