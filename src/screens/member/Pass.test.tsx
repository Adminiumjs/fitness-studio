// @vitest-environment happy-dom
/** The pass: when it is there, what it says, and that its picture holds the bare code. */
import { afterEach, expect, it } from "vitest";

import { clean, openMember, textOf } from "../../testing/render.tsx";

afterEach(clean);
const main = (page: HTMLElement) => textOf(page.querySelector("main"));

it("an hour before the class: the code, the spot, the room, from when to when and where", async () => {
  const { page, world } = await openMember("pass", { as: "svenja-paulsen", now: "2026-10-15T15:05:00Z" });
  expect(page.querySelector('svg[aria-label="Pass code"]')).not.toBeNull();
  expect(main(page)).toContain("Thu 15 Oct, 18:00–18:50Spot R7Reformer RoomOttensenValid from 17:00 to 18:50 at Ottensen");
  // The code is a picture for a scanner: never words on the page, and never an address.
  const code = (await world.pass(null)).today!.code!;
  expect(main(page)).not.toContain(code);
  expect(code).toMatch(/^[A-Z0-9]{16}$/);
});
it("before that: when it appears", async () => {
  const { page } = await openMember("pass", { as: "svenja-paulsen" });
  expect(main(page)).toContain("Your pass for Reformer Flow appears at 17:00, an hour before the class.");
  expect(page.querySelector('svg[aria-label="Pass code"]')).toBeNull();
});
it("no class today: the next one", async () => {
  expect(main((await openMember("pass", { as: "daniel" })).page)).toContain("No class todayYour pass appears an hour before your next class.Your next pass: Private Reformer, from Fri 16 Oct, 06:30.");
});
it("a guardian opens the child's", async () => {
  const { page } = await openMember("pass", { as: "jana", forId: "paula", now: "2026-10-17T07:05:00Z" });
  expect(main(page)).toContain("Paula's pass");
  expect(main(page)).toContain("Valid from 09:00 to 10:45 at Winterhude");
  expect(main(page)).toContain("Show it at the door when you bring Paula.");
});
it("while Adminium has no such door, it says whom to ask and shows no picture", async () => {
  const { page } = await openMember("pass", { as: "svenja-paulsen", now: "2026-10-15T15:05:00Z", without: ["pass"] });
  expect(main(page)).toContain("This is not open online yet.");
  expect(page.querySelector('svg[aria-label="Pass code"]')).toBeNull();
});
