// @vitest-environment happy-dom
/** One's own account, the optional health answers, and a guardian's family. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { SignInError } from "../../data/port.ts";
import { app } from "../../state/app.ts";
import { clean, control, dialog, field, has, openMember, press, textOf, type } from "../../testing/render.tsx";

afterEach(clean);
const main = (page: HTMLElement) => page.querySelector<HTMLElement>("main")!;

describe("the account", () => {
  it("shows the details, the signed rules, the contracts and the right to withdraw while it runs", async () => {
    const { page } = await openMember("account", { as: "lena" });
    const text = textOf(main(page));
    expect(field(page, "E-mail").readOnly).toBe(true);
    for (const words of ["Version 3 (from Thu 1 Oct) · signed Sat 10 Oct, 09:12", "Cancel a contract", "Withdraw from contractWithin 14 days of buying or joining online · until Sat 24 Oct", "This device"]) expect(text).toContain(words);
  });
  it("saving appears once something changed, and is kept", async () => {
    const { page } = await openMember("account", { as: "lena" });
    expect(has(page, "Save")).toBe(false);
    await type(field(page, "Name"), "Lena Koch-Meyer");
    await press(control(page, "Save"));
    expect(app.get().me?.name).toBe("Lena Koch-Meyer");
    expect(has(page, "Save")).toBe(false);
  });
  it("health: nothing is asked for, nothing is kept without the tick, and one press takes it all back", async () => {
    const { page, world } = await openMember("account", { as: "lena" });
    expect(textOf(main(page))).toContain("You haven't written anything. That is fine.");
    await press(control(page, "Write something"));
    const box = main(page).querySelector("textarea");
    await type(box, "An example answer");
    await press(control(page, "Save"));
    expect(textOf(main(page).querySelector('[role="alert"]'))).toContain("only keep it with your consent");
    expect((await world.account()).health).toEqual({ given: null });
    await press(field(page, /^I explicitly agree/));
    await press(control(page, "Save"));
    expect(textOf(main(page))).toContain("An example answerConsent, version 1 · confirmed Thu 15 Oct");
    await press(control(page, "Withdraw consent and delete them"));
    expect((await world.account()).health).toEqual({ given: null });
    expect(textOf(main(page))).not.toContain("An example answer");
  });
  it("without the door there is no health card at all", async () => {
    expect(textOf(main((await openMember("account", { as: "lena", without: ["health"] })).page))).not.toContain("Health");
  });
  it("erasing asks first, says that a contract runs on, and leaves nobody signed in", async () => {
    const { page } = await openMember("account", { as: "lena" });
    await press(control(page, "Erase my account"));
    expect(textOf(dialog())).toContain("Erasing your account doesn't cancel a membership.");
    await press(control(dialog(), "Erase it"));
    expect(app.get()).toMatchObject({ me: null, view: "timetable" });
  });
  it("where Adminium wants a fresh sign-in, nothing is erased and the way there is offered", async () => {
    const { page, world } = await openMember("account", { as: "lena" });
    vi.spyOn(world, "erase").mockRejectedValue(new SignInError("step-up"));
    await press(control(page, "Erase my account"));
    await press(control(dialog(), "Erase it"));
    expect(textOf(dialog())).toContain("For this we need a fresh sign-in");
    await press(control(dialog(), "Sign in"));
    expect(app.get()).toMatchObject({ view: "signin", after: { view: "account" } });
  });
  it("Lotta, whose guardian pays, has no contracts and no family there", async () => {
    const text = textOf(main((await openMember("account", { as: "lotta" })).page));
    expect(text).not.toMatch(/Money and contracts|Family|Cancel a contract/);
  });
});

describe("the family", () => {
  it("Paula is booked by Jana; Lotta has her own login", async () => {
    const { page } = await openMember("family", { as: "jana" });
    const text = textOf(main(page));
    expect(text).toContain("Paula · 7No login; you book and pay for PaulaBooked by youHouse rules signed by you for Paula · Mon 5 Oct");
    expect(text).toContain("Lotta · 16Own login since Sat 10 OctOwn login");
  });
  it("a child needs a full name and a birthday that has been", async () => {
    const { page, world } = await openMember("family", { as: "tim" });
    await type(field(page, "Child's name"), "Emil");
    await press(control(page, "Add Emil"));
    expect(textOf(main(page).querySelector('[role="alert"]'))).toBe("Type a first and a family name.");
    await type(field(page, "Child's name"), "Emil Berger");
    await type(field(page, "Date of birth"), "2027-01-01");
    await press(control(page, "Add Emil"));
    expect(textOf(main(page).querySelector('[role="alert"]'))).toBe("Give a date of birth in the past.");
    await type(field(page, "Date of birth"), "2018-03-01");
    await press(control(page, "Add Emil"));
    expect((await world.me())!.children).toMatchObject([{ name: "Emil Berger", age: 8, login: { state: "none" } }]);
    expect(textOf(main(page))).toContain("No login; you book and pay for Emil");
  });
  it("a sign-in of their own is offered from sixteen on, and goes to the child's own address", async () => {
    const { page } = await openMember("family", { as: "tim", prepare: (w) => { void w.addChild("Emil Berger", "2010-03-01"); void w.addChild("Ida Berger", "2015-03-01"); } });
    expect(has(page, "Give Ida their own login")).toBe(false);
    await press(control(page, "Give Emil their own login"));
    expect(textOf(dialog())).toContain("Emil can book with what you bought for them, and can’t buy.");
    await type(field(dialog(), "E-mail of Emil"), "emil@example.com");
    await press(control(dialog(), "Send the invitation"));
    expect(textOf(main(page))).toContain("Invitation sent to e…@example.com");
  });
  it("a second guardian sees nothing until the desk confirms them", async () => {
    const { page } = await openMember("family", { as: "jana" });
    await type(field(page, "Their e-mail"), "other@example.com");
    await press(control(page, "Send the invitation"));
    expect(textOf(main(page))).toContain("Until then they see nothing about your children.");
  });
  it("while Adminium has no such door the children are shown and nothing is offered", async () => {
    const { page } = await openMember("family", { as: "jana", without: ["family"] });
    expect(textOf(main(page))).toContain("This is not open online yet.");
    expect(main(page).querySelectorAll("form").length).toBe(0);
    expect(textOf(main(page))).toContain("Paula · 7");
  });
});
