// @vitest-environment happy-dom
/** One's own classes, and what a cancel costs, in the exact words. */
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, field, has, openMember, press, textOf } from "../../testing/render.tsx";

afterEach(clean);
const main = (page: HTMLElement) => textOf(page.querySelector("main"));

describe("the list", () => {
  it("Lena: two booked with what they used and until when they are free, one waiting, one past", async () => {
    const { page } = await openMember("classes", { as: "lena" });
    const text = main(page);
    expect(text).toContain("Reformer Flow · Sun 18 Oct 10:00 · R6Reformer Room, Ottensen · 1 of Ten ClassesFree to cancel until Sat 17 Oct, 22:00");
    expect(text).toContain("1st of 2If a place frees up before 16:00, we book you in with 1 of your Ten Classes and let you know. After that the list closes.If we book you in, you can still cancel for free until 17:00.");
    expect(text).toContain("Ten Classes · 7 left, until 14 Oct 2027");
    expect(text).toContain("Mat Pilates · Thu 15 Oct 07:001 of Ten ClassesAttended");
  });
  it("Marco: a no-show, a visit and a late cancel, each with its fee as it stands", async () => {
    const text = main((await openMember("classes", { as: "marco" })).page);
    expect(text).toContain("Not checked in · flat fee €10.00 may follow after Fri 16 Oct, 07:50No-show");
    expect(text).toContain("Cancelled late · flat fee €10.00 paidLate cancel");
  });
  it("Leonie: the place offered, until when, and the way to take it", async () => {
    const { page } = await openMember("classes", { as: "leonie" });
    expect(main(page)).toContain("with Ole (sub) · Reformer Room · spot R8A place is yours until 16:10");
    expect(has(page, "Take it")).toBe(true);
  });
  it("Jana sees her children's classes by name; the switcher narrows to one", async () => {
    expect(main((await openMember("classes", { as: "jana" })).page)).toContain("for Paula · Studio Alster, Winterhude · Included in Kids Dance");
    expect(main((await openMember("classes", { as: "jana", forId: "paula" })).page)).not.toContain("Barre Burn");
  });
  it("Lotta sees what Jana bought for her, and nothing to buy", async () => {
    const { page } = await openMember("classes", { as: "lotta" });
    expect(main(page)).toContain("Five Classes from Jana, for you · 3 left, until 16 Oct 2027 Need more classes? Ask Jana.");
    expect(main(page)).not.toMatch(/€|Buy |See prices/);
  });
  it("Tim, with nothing yet, is shown where to begin", async () => {
    const { page } = await openMember("classes", { as: "carla-meyer", prepare: (w) => void w.made.splice(0) });
    expect(main(page)).toContain("No classes yet");
    expect(has(page, "Find a class")).toBe(true);
  });
  it("a visitor is asked who they are", async () => {
    expect(main((await openMember("classes")).page)).toContain("Sign in to see this page.");
  });
});

describe("cancelling says exactly what is lost", () => {
  const open = async (who: string, name: RegExp) => {
    const opened = await openMember("classes", { as: who });
    await press(control(opened.page, name));
    return { ...opened, text: textOf(dialog()) };
  };
  it("in time, with a pack: nothing", async () => {
    const { text, world } = await open("lena", /^Cancel Reformer Flow, Sun/);
    expect(text).toContain("You lose nothing: the class goes back to your Ten Classes. Free until Sat 17 Oct, 22:00.");
    await press(control(dialog(), "Cancel my place"));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect((await world.wallet()).packs.find((p) => p.id === "v002")!.left).toBe(8);
  });
  it("late, with a pack: the class", async () => {
    const { text } = await open("nina-vollmer", /^Cancel Vinyasa/);
    expect(text).toContain("The credit isn’t given back. The class counts as used on your Ten Classes, unless somebody takes your place.");
    expect(text).not.toContain("I can show why");
  });
  it("late, with a membership: the flat fee, and the reason one can show", async () => {
    const { text } = await open("greta", /^Cancel Vinyasa/);
    expect(text).toContain("Included in Eight a Month · free cancellation ended Thu 15 Oct, 07:00");
    expect(text).toContain("This booking uses your membership: you may get a pay link for a flat fee of €10.00 after the class. There is no fee if somebody takes your place.");
    expect(field(dialog(), /^I can’t come, and I can show why/).checked).toBe(false);
  });
  it("late, while somebody waits: nothing is promised, and it says what happens if they take it", async () => {
    const { text } = await open("svenja-paulsen", /^Cancel Reformer Flow/);
    expect(text).toContain("There is no fee if somebody takes your place.");
    expect(text).not.toContain("You lose nothing");
  });
  it("when the free time runs out in between, nothing is cancelled and the new cost is shown", async () => {
    const { world } = await open("lena", /^Cancel Reformer Flow, Sun/);
    world.setNow("2026-10-18T06:00:00Z");
    await press(control(dialog(), "Cancel my place"));
    expect(textOf(dialog())).toContain("Free cancellation just ended, so nothing was cancelled yet.");
    expect(textOf(dialog())).toContain("The credit isn’t given back.");
  });
});

it("the calendar address can be replaced, and says who can see it", async () => {
  const { page } = await openMember("classes", { as: "lena" });
  await press(control(page, "Add to my calendar"));
  const before = field(dialog(), "Your link").value;
  expect(textOf(dialog())).toContain("Anyone with this link sees your classes; you can reset it.");
  await press(control(dialog(), "Reset the link"));
  expect(field(dialog(), "Your link").value).not.toBe(before);
});
it("leaving the list", async () => {
  const { page, world } = await openMember("classes", { as: "lena" });
  await press(control(page, "Leave the list"));
  expect(await world.waiting()).toEqual([]);
  expect(main(page)).not.toContain("1st of 2");
});
