// @vitest-environment happy-dom
/** One's own account, the optional health answers, and a guardian's family. */
import { afterEach, describe, expect, it, vi } from "vitest";

import { Refused, SignInError } from "../../data/port.ts";
import { PayingUnread, StillPaying } from "../../data/paying.ts";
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
  it("reminders start on and texts off, and a yes to texts needs a number", async () => {
    const { page } = await openMember("account", { as: "lena" });
    expect(field(page, "Remind me before a class").checked).toBe(true);
    const texts = field(page, /^Text me about my classes/);
    expect(texts.checked).toBe(false);
    await press(texts);
    await type(field(page, "Mobile number"), "");
    await press(control(page, "Save"));
    expect(textOf(main(page))).toContain("Type your mobile number first.");
    expect(app.get().me).toMatchObject({ texts: false });
    await type(field(page, "Mobile number"), "+49 170 0000000");
    await press(control(page, "Save"));
    expect(app.get().me).toMatchObject({ reminders: true, texts: true, phone: "+49 170 0000000" });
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
    expect((await world.account()).health).toMatchObject({ given: null });
    await press(field(page, /^I explicitly agree/));
    await press(control(page, "Save"));
    expect(textOf(main(page))).toContain("An example answerConfirmed Thu 15 Oct. Deleted on Fri 15 Oct 2027 at the latest");
    await press(control(page, "Withdraw consent and delete them"));
    expect((await world.account()).health).toMatchObject({ given: null });
    expect(textOf(main(page))).not.toContain("An example answer");
  });
  it("without the door there is no health card at all", async () => {
    expect(textOf(main((await openMember("account", { as: "lena", without: ["health"] })).page))).not.toContain("Health");
  });
  it("erasing asks first, says that a contract runs on, and leaves nobody signed in", async () => {
    const { page } = await openMember("account", { as: "lena" });
    await press(control(page, "Delete my account"));
    expect(textOf(dialog())).toContain("Deleting your account doesn't cancel a membership.");
    await press(control(dialog(), "Delete it"));
    expect(app.get()).toMatchObject({ me: null, view: "timetable" });
  });
  it("whoever still pays, for themselves or a child, keeps the account and is told why, with the way to the cancel page", async () => {
    for (const as of ["daniel", "jana"]) {
      const { page, world } = await openMember("account", { as });
      await press(control(page, "Delete my account"));
      await press(control(dialog(), "Delete it"));
      expect(textOf(dialog().querySelector('[role="alert"]'))).toBe("You still pay for a membership. Cancel it first, then delete your account. Cancel a contract");
      expect((await world.me())?.id).toBe(as);
      await press(control(dialog(), "Cancel a contract"));
      expect(app.get().view).toBe("cancel");
      clean();
    }
  });
  it("one that ends later, a payment left open and memberships nobody could read each have their words", async () => {
    const said = [
      [new StillPaying({ reason: "ends-later", until: "2027-03-01" }), "Your membership is cancelled and paid until Mon 1 Mar 2027. You can delete your account after that."],
      [new StillPaying({ reason: "ends-later", until: null }), "Your membership is cancelled and hasn’t ended yet."],
      [new StillPaying({ reason: "starting", until: null }), "Finish it, or try again later."],
      [new StillPaying({ reason: "starting", until: "2026-10-15T14:00:00.000Z" }), "Finish it, or try again after Thu 15 Oct, 16:00."],
      [new PayingUnread(), "so nothing was deleted. Try again in a moment."],
    ] as const;
    const { page, world } = await openMember("account", { as: "lena" });
    await press(control(page, "Delete my account"));
    for (const [error, words] of said) {
      vi.spyOn(world, "erase").mockRejectedValue(error);
      await press(control(dialog(), "Delete it"));
      expect(textOf(dialog().querySelector('[role="alert"]'))).toContain(words);
    }
    expect(app.get().me).not.toBeNull();
  });
  it("where Adminium wants a fresh sign-in, nothing is erased and the way there is offered", async () => {
    const { page, world } = await openMember("account", { as: "lena" });
    vi.spyOn(world, "erase").mockRejectedValue(new SignInError("step-up"));
    await press(control(page, "Delete my account"));
    await press(control(dialog(), "Delete it"));
    expect(textOf(dialog())).toContain("Please sign in again first");
    await press(control(dialog(), "Sign in"));
    expect(app.get()).toMatchObject({ view: "signin", after: { view: "account" } });
  });
  it("Lotta, whose guardian pays, has no contracts and no family there", async () => {
    const text = textOf(main((await openMember("account", { as: "lotta" })).page));
    expect(text).not.toMatch(/Money and contracts|Family|Cancel a contract/);
  });
});

describe("the family", () => {
  it("a guardian whose own date of birth isn't known is asked for it there, and goes on", async () => {
    let known = false;
    const { page, world } = await openMember("family", { as: "tim", prepare: (w) => {
      const [add, keep] = [w.addChild.bind(w), w.saveBorn.bind(w)];
      w.addChild = async (name, born) => { if (!known) throw new Refused({ why: "born" }); return add(name, born); };
      w.saveBorn = async (born, forId) => { known = true; return keep(born, forId); };
    } });
    await type(field(page, "Child's name"), "Emil Berger");
    await type(field(page, "Date of birth"), "2015-03-01");
    await press(control(page, "Add Emil"));
    const asked = page.querySelector<HTMLElement>("[data-born]")!;
    expect(textOf(asked)).toContain("We ask once: only an adult can add a child.");
    await type(field(asked, "Date of birth"), "1988-02-01");
    await press(control(asked, "Continue"));
    expect(page.querySelector("[data-born]")).toBeNull();
    await press(control(page, "Add Emil"));
    expect((await world.me())!.children.map((c) => c.name)).toContain("Emil Berger");
  });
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
    expect(textOf(main(page).querySelector('[role="alert"]'))).toBe("Enter a date of birth in the past.");
    await type(field(page, "Date of birth"), "2018-03-01");
    await press(control(page, "Add Emil"));
    expect((await world.me())!.children).toMatchObject([{ name: "Emil Berger", age: 8, login: { state: "none" } }]);
    expect(textOf(main(page))).toContain("No login; you book and pay for Emil");
  });
  it("a sign-in of their own is offered from sixteen on, and goes to the child's own address", async () => {
    const { page } = await openMember("family", { as: "tim", prepare: (w) => { void w.addChild("Emil Berger", "2010-03-01"); void w.addChild("Ida Berger", "2015-03-01"); } });
    expect(has(page, "Give Ida their own login")).toBe(false);
    await press(control(page, "Give Emil their own login"));
    expect(textOf(dialog())).toContain("Emil can book with what you bought, but can’t buy anything.");
    await type(field(dialog(), "E-mail of Emil"), "emil@example.com");
    await press(control(dialog(), "Send the invitation"));
    expect(textOf(main(page))).toContain("Invitation sent to e…@example.com");
    expect(textOf(main(page))).toContain("No e-mail came? The address may have been used here before. Get in touch with us.");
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

describe("a child the studio added at the desk", () => {
  const added = (world: { deskAddsChild(guardian: string, name: string, born: string): void }) => world.deskAddsChild("nora", "Paula Kühn", "2016-04-02");
  it("is confirmed with one press, and is then booked for like any other", async () => {
    const { page } = await openMember("family", { as: "nora", prepare: added });
    expect(textOf(main(page))).toContain("Is Paula Kühn your child?");
    const before = app.get().me!.children.length;
    await press(control(page, "Yes, I look after Paula"));
    expect(app.get().me).toMatchObject({ toConfirm: [] });
    expect(app.get().me!.children).toHaveLength(before + 1);
    expect(has(page, "Yes, I look after Paula")).toBe(false);
  });
  it("a sign-in that is too old is asked for again, and nothing is confirmed", async () => {
    const { page, world } = await openMember("family", { as: "nora", prepare: added });
    vi.spyOn(world, "confirmChild").mockRejectedValue(new SignInError("step-up"));
    await press(control(page, "Yes, I look after Paula"));
    expect(textOf(main(page).querySelector('[role="alert"]'))).toContain("Please sign in again first");
    expect(app.get().me!.toConfirm).toHaveLength(1);
  });
});
