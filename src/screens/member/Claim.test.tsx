// @vitest-environment happy-dom
/** A place offered: until when, what it costs, and each way it can end. */
import { afterEach, expect, it } from "vitest";

import { app } from "../../state/app.ts";
import { clean, control, has, openMember, press, textOf } from "../../testing/render.tsx";

afterEach(clean);
const main = (page: HTMLElement) => textOf(page.querySelector("main"));
const open = (more = {}) => openMember("claim", { as: "leonie", rest: "s1016-1800-ref", ...more });

it("says what freed, until when it is theirs, what they'd pay and who sells it", async () => {
  const text = main((await open()).page);
  for (const words of ["Reformer Strong", "with Ole (sub)", "Yours until 16:10", "Offered Thu 15 Oct, 15:40 · spot R8", "Reformer drop-in", "€34.00", "Sold by Hafenlicht Studio. Prices include 19% VAT.", "Free to cancel until Fri 16 Oct, 06:00.", "Places that free up between 22:00 and 07:00 are open to everyone."]) expect(text).toContain(words);
});
it("taken: booked on the spot, with what was paid and when the pass appears", async () => {
  const { page, world } = await open();
  await press(control(page, "Take it · pay €34.00"));
  expect(main(page)).toContain("You’re booked. Reformer Strong, Fri 16 Oct, 18:00, spot R8. Reformer drop-in: €34.00 paid.");
  expect(main(page)).toContain("Your pass appears Fri 16 Oct, 17:00");
  expect((await world.bookings()).some((b) => b.sessionId === "s1016-1800-ref" && b.state === "booked")).toBe(true);
});
it("passed on: it goes to the next person and the member is back at their classes", async () => {
  const { page, world } = await open();
  await press(control(page, "No thanks, give it to the next person"));
  expect(app.get().view).toBe("classes");
  expect(await world.waiting()).toEqual([]);
});
it("a minute after its end nothing can be pressed, and nothing was paid", async () => {
  const { page } = await open({ now: "2026-10-15T14:11:00Z" });
  expect(main(page)).toContain("Too late: the place went to the next person.You are still on the waiting list for this class.");
  expect(has(page, /^Take it/)).toBe(false);
});
it("pressed too late, or after the desk gave it away: said as it is", async () => {
  const late = await open();
  late.world.setNow("2026-10-15T14:11:00Z");
  await press(control(late.page, /^Take it/));
  expect(main(late.page)).toContain("Too late");
  const taken = await open();
  taken.world.waits.find((w) => w.person === "leonie")!.state = "closed";
  await press(control(taken.page, /^Take it/));
  expect(main(taken.page)).toContain("Already taken. Nothing was paid. You stay on the waiting list.");
});
it("nobody else can open it", async () => {
  expect(main((await open({ as: "daniel" })).page)).toContain("This page isn't here");
  expect(main((await open({ as: null })).page)).toContain("Sign in to see this page.");
});
it("the mail's link opened again once they are booked says so, and leads to their classes", async () => {
  const { world } = await openMember("classes", { as: "daniel" });
  const shown = new Set((await world.sessions("2026-10-15", "2026-12-01")).map((x) => x.id));
  const booked = (await world.bookings()).find((b) => b.state === "booked" && b.forId === null && shown.has(b.sessionId))!;
  const { page } = await open({ as: "daniel", rest: booked.sessionId });
  expect(main(page)).toContain("You’re booked.");
  await press(control(page, "See My classes"));
  expect(app.get().view).toBe("classes");
});
