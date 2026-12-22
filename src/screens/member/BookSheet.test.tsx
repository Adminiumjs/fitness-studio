// @vitest-environment happy-dom
/** The book sheet: Adminium's answer for each person the boards draw, and what a press does. */
import { afterEach, describe, expect, it } from "vitest";

import type { WorldOptions } from "../../data/sample-world.ts";
import { app } from "../../state/app.ts";
import { clean, control, dialog, field, has, openMember, press, settle, textOf, type, type Opened } from "../../testing/render.tsx";
import { act } from "react";

afterEach(clean);
async function sheetFor(as: string | null, sessionId: string, more: WorldOptions & { forId?: string; place?: string; prepare?: Opened extends never ? never : (w: Opened["world"]) => void } = {}): Promise<Opened & { sheet: HTMLElement }> {
  const opened = await openMember("timetable", { as, ...more });
  await act(async () => app.set({ sheet: sessionId }));
  await settle();
  return { ...opened, sheet: dialog() };
}
const foot = () => textOf(dialog().querySelector(".sheet-foot"));

describe("with something that covers the class", () => {
  it("says so where a place is left but every spot is taken or out of order, and books nothing", async () => {
    const { sheet } = await sheetFor("lena", "s1017-1000-ref", {
      prepare: (w) => {
        const real = w.mayBook.bind(w);
        w.mayBook = async (...ask) => { const a = await real(...ask); return { ...a, spots: a.spots!.map((s) => (s.state === "free" ? { ...s, state: "taken" as const } : s)) }; };
      },
    });
    expect(textOf(sheet)).toContain("No spot is free");
    expect(has(sheet, /^Book/)).toBe(false);
    expect(foot()).toBe("Back to the timetable");
  });
  it("a pack: what is left, until when, the spot, the free time, and a button that says what it uses", async () => {
    const { sheet, world } = await sheetFor("lena", "s1017-1000-ref");
    expect(textOf(sheet)).toContain("Ten Classes · 7 left, until 14 Oct 2027 · uses 1");
    expect(textOf(sheet)).toContain("Free to cancel until Fri 16 Oct, 22:00. After that the credit isn’t given back.");
    expect(control(sheet, "R4: Taken").getAttribute("aria-disabled")).toBe("true");
    expect(control(sheet, "R3: Out of order until Mon 19 Oct").getAttribute("aria-disabled")).toBe("true");
    // Pressing a taken one changes nothing.
    await press(control(sheet, "R4: Taken"));
    expect(has(sheet, "R1: Yours")).toBe(true);
    await press(control(sheet, "R2: Free"));
    await press(control(sheet, "Book · uses 1 of your 7 Ten Classes"));
    expect(textOf(dialog())).toContain("You’re booked. Spot R2. Used: 1 of Ten Classes.");
    expect((await world.wallet()).packs.find((p) => p.id === "v002")!.left).toBe(6);
  });
  it("a membership: included, with the flat fee said before the press", async () => {
    const { sheet } = await sheetFor("daniel", "s1017-0900-ref");
    expect(textOf(sheet)).toContain("Included in Unlimited 12");
    expect(textOf(sheet)).toContain("If you cancel late or don’t come, you may get a pay link for a flat fee of €10.00.");
    expect(foot()).toBe("Book · included in Unlimited 12");
  });
  it("a guardian books for the child the switcher names", async () => {
    const { sheet } = await sheetFor("jana", "s1016-1800-alster", { forId: "lotta", place: "L2" });
    expect(foot()).toBe("Book for Lotta · uses 1 of 3 Five Classes");
    await press(control(sheet, /^Book for Lotta/));
    expect(textOf(dialog())).toContain("Lotta is booked.");
  });
});

describe("the first booking", () => {
  it("asks for the house rules, signed with a full name, then goes on", async () => {
    const { sheet } = await sheetFor("tim", "s1015-1900-alster", { place: "L2" });
    expect(textOf(sheet)).toContain("House rules · Version 3 · 1 Oct 2026");
    expect(field(sheet, "Type your full name to sign").value).toBe("");
    await type(field(sheet, "Type your full name to sign"), "Tim");
    await press(control(sheet, "Sign and continue"));
    expect(textOf(dialog())).toContain("Type your first and family name.");
    await type(field(dialog(), "Type your full name to sign"), "Tim Berger");
    await press(control(dialog(), "Sign and continue"));
    expect(textOf(dialog())).toContain("Signed by Tim Berger · Thu 15 Oct, 15:40");
    await press(control(dialog(), "Continue"));
    expect(textOf(dialog())).toContain("You have nothing that covers this class");
  });
  it("then offers the intro offer and one class, with whose prices they are", async () => {
    const { sheet, world } = await sheetFor("tim", "s1015-1900-alster", { place: "L2", prepare: (w) => void w.sign(3, "Tim Berger", null) });
    expect(textOf(sheet)).toContain("Intro offer · Three for €39€39.00");
    expect(textOf(sheet)).toContain("Drop-in · this class only€26.00");
    // Before paying: a class on a set date can't be withdrawn from.
    expect(textOf(sheet)).toContain("No right of withdrawal: a booking for a set date.");
    expect(textOf(sheet)).toContain("Sold by Hafenlicht Studio. Prices include 19% VAT.");
    // Bought on its own page, with everything one must see and tick before paying; the class is booked with it after.
    await press(control(sheet, "See the intro offer"));
    expect(app.get()).toMatchObject({ view: "join" });
    expect((await world.wallet()).packs).toEqual([]);
  });
});

describe("a full class", () => {
  it("offers the list with the place one would take, and what a place will use", async () => {
    const { sheet, world } = await sheetFor("daniel", "s1015-1800-ref");
    expect(textOf(sheet)).toContain("Reformer Flow is full");
    expect(textOf(sheet)).toContain("You’d be 3rd");
    expect(textOf(sheet)).toContain("If a place frees up before Thu 15 Oct, 16:00, we book you in with Unlimited 12 and let you know.");
    await press(control(sheet, "Join the waiting list"));
    expect(textOf(dialog())).toContain("You are 3rd in line");
    expect(await world.waiting()).toMatchObject([{ position: 3, of: 3 }]);
  });
  it("somebody who holds nothing is told they get the place to take, not that they are booked", async () => {
    const { sheet } = await sheetFor("leonie", "s1015-1800-ref");
    expect(textOf(sheet)).toContain("You have nothing that covers this class. If a place frees up before Thu 15 Oct, 16:00, we hold it for you for a short time");
  });
  it("the last place taken while the sheet was open: nothing is booked, and the sheet says so", async () => {
    const { sheet, world } = await sheetFor("daniel", "s1017-0900-ref");
    for (const person of ["lena"]) {
      world.made.push({ id: `x-${person}`, session: "s1017-0900-ref", person, way: "pack", with: "v002", by: person, spot: "R1", state: "booked", desk: false, promoted: false, refilled: false });
      (world as unknown as { recount: (id: string) => void }).recount("s1017-0900-ref");
    }
    await press(control(sheet, /^Book ·/));
    expect(textOf(dialog())).toContain("Somebody just took the last place. Nothing was used or charged.");
    expect((await world.bookings()).some((b) => b.sessionId === "s1017-0900-ref")).toBe(false);
  });
});

describe("a refusal", () => {
  const cases: [string, string, string, string, { forId?: string }?][] = [
    ["blocked", "yusuf", "s1015-1900-alster", "Booking blocked until Mon 19 Oct"],
    ["not open", "lena", "s1019-1800-ref", "Not open yetBooking opens Sun 18 Oct, 12:00. Members: Sat 17 Oct, 12:00."],
    ["too old", "anke-hartmann", "s1017-1000-alster", "Kids Dance 6–9 is for ages 6–9. Finn is 10.", { forId: "finn-hartmann" }],
    ["same time", "lena", "s1017-0900-ref", "You already have a class at that time. Mat Pilates, Sat 17 Oct, 09:00–09:50, Studio Elbe."],
    ["owes", "moritz-engel", "s1015-1900-alster", "Pay €92.00 to book again"],
  ];
  it.each(cases)("%s", async (_name, who, session, words, more) => {
    const { sheet } = await sheetFor(who, session, more);
    expect(textOf(sheet)).toContain(words);
    expect(has(sheet, /^Book|^Pay and book/)).toBe(false);
  });
  it("a membership that starts later: when, and one class to buy until then", async () => {
    const { sheet } = await sheetFor("hannah", "s1015-1900-alster");
    expect(textOf(sheet)).toContain("Starts on Wed 28 Oct");
    expect(foot()).toBe("Pay and book");
  });
  it("a teenager with nothing left is sent to whoever pays, and sees no price", async () => {
    const { sheet } = await sheetFor("lotta", "s1016-1800-alster", { prepare: (w) => void (w.packs.find((p) => p.id === "v003")!.usedEarlier = 5) });
    expect(textOf(sheet)).toContain("You book with the classes Jana bought for you. Need more? Ask Jana.");
    expect(textOf(sheet)).not.toMatch(/€/);
  });
});

it("a visitor is asked to sign in, and comes back to the class", async () => {
  const { sheet } = await sheetFor(null, "s1017-1000-ref");
  expect(textOf(sheet)).not.toMatch(/€|left/);
  await press(control(sheet, "Sign in to book"));
  expect(app.get()).toMatchObject({ view: "signin", after: { view: "timetable", sheet: "s1017-1000-ref" } });
});

describe("the keyboard", () => {
  it("goes into the sheet, stays there, and Escape hands it back", async () => {
    const opened = await openMember("timetable", { as: "lena" });
    const button = control(opened.page, "Book Reformer Strong, Sat 17 Oct, 10:00");
    button.focus();
    await press(button);
    expect(dialog().contains(document.activeElement)).toBe(true);
    const last = control(dialog(), /^Book ·/);
    last.focus();
    await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })));
    expect(document.activeElement).toBe(control(dialog(), "Close"));
    await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    await settle();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});

describe("a date of birth nobody knows", () => {
  it("is asked once before the first purchase, and buying goes on from there", async () => {
    const { sheet, world } = await sheetFor("tim", "s1017-1000-ref", { prepare: (w) => { w.ageless.add("tim"); w.signed.set("tim", "2026-10-10T08:00:00Z"); } });
    expect(textOf(sheet)).toContain("When were you born?");
    expect(textOf(sheet)).not.toMatch(/€34|Pay and book/);
    await press(control(sheet, "Continue"));
    expect(textOf(dialog())).toContain("Enter a date of birth in the past.");
    await type(field(dialog(), "Date of birth"), "1991-04-02");
    await press(control(dialog(), "Continue"));
    expect(world.ageless.has("tim")).toBe(false);
    expect(textOf(dialog())).toContain("€34.00");
  });
  it("while Adminium can't keep it, the sheet says whom to tell and sells nothing", async () => {
    const { sheet } = await sheetFor("tim", "s1017-1000-ref", { without: ["age"], prepare: (w) => { w.ageless.add("tim"); w.signed.set("tim", "2026-10-10T08:00:00Z"); } });
    expect(textOf(sheet)).toContain("The studio needs your date of birth before you can go on. Tell them: hallo@hafenlicht.example");
    expect(sheet.querySelector("input")).toBeNull();
  });
});
