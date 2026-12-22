// @vitest-environment happy-dom
/** The timetable, as the people of the sample studio see it. */
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, has, openMember, press, textOf, type } from "../../testing/render.tsx";

afterEach(clean);
const cards = (page: HTMLElement, day: string) => [...page.querySelectorAll(`.week section[aria-label="${day}"] article`)].map(textOf);
const card = (page: HTMLElement, day: string, start: string, title: string) => cards(page, day).find((c) => c.startsWith(start) && c.includes(title));

describe("a member's week", () => {
  it("says what is theirs, what has ended, what is full and what is left", async () => {
    const { page } = await openMember("timetable", { as: "daniel" });
    expect(card(page, "Mon 12 Oct", "19:00", "Reformer Flow")).toContain("Attended");
    expect(card(page, "Wed 14 Oct", "07:00", "Yin Yoga")).toContain("Cancelled by the studio");
    expect(card(page, "Thu 15 Oct", "18:00", "Reformer Flow")).toContain("Join waiting list (2 waiting)");
    expect(card(page, "Thu 15 Oct", "19:00", "Reformer Flow")).toContain("1 left");
    expect(card(page, "Fri 16 Oct", "18:00", "Reformer Strong")).toContain("with Ole (sub)");
    expect(card(page, "Sat 17 Oct", "10:00", "Reformer Strong")).toContain("Booked · R10");
    // Plenty of places: no number to hurry anybody.
    expect(card(page, "Sat 17 Oct", "09:00", "Mat Pilates")).not.toContain("left");
  });
  it("next week opens for a member a day before it opens for everyone", async () => {
    const { page } = await openMember("timetable", { as: "daniel" });
    expect(textOf(page.querySelector(".peek"))).toContain("Booking opens for you Sat 17 Oct, 12:00, for everyone Sun 18 Oct, 12:00.");
    const visitor = await openMember("timetable");
    expect(textOf(visitor.page.querySelector(".peek"))).toContain("Booking opens Sun 18 Oct, 12:00.");
    expect(control(visitor.page.querySelector(".peek")!, /Opens/).getAttribute("aria-disabled")).toBe("true");
  });
  it("the book button opens the sheet of its class", async () => {
    const { page } = await openMember("timetable", { as: "lena" });
    await press(control(page, "Book Reformer Strong, Sat 17 Oct, 10:00"));
    expect(textOf(dialog())).toContain("Reformer Strong");
  });
});

describe("what is not on the public timetable", () => {
  it("a visitor sees no private and no children's class; a guardian sees the children's", async () => {
    const visitor = await openMember("timetable", { place: "L2" });
    expect(textOf(visitor.page)).not.toContain("Kids Dance");
    expect(textOf(visitor.page)).not.toContain("Private Reformer");
    const { page } = await openMember("timetable", { as: "jana", place: "L2" });
    expect(card(page, "Sat 17 Oct", "10:00", "Kids Dance")).toContain("Paula is booked");
  });
});

describe("finding a class", () => {
  it("filters by type, level and instructor, and clears them", async () => {
    const { page } = await openMember("timetable");
    const before = page.querySelectorAll(".week article").length;
    await type(page.querySelector('select[aria-label="Class type"]'), "yin");
    const titles = [...page.querySelectorAll(".week .sess-name")].map(textOf);
    expect(titles.length).toBeGreaterThan(0);
    expect(new Set(titles)).toEqual(new Set(["Yin Yoga"]));
    await press(control(page, "Clear"));
    expect(page.querySelectorAll(".week article").length).toBe(before);
  });
  it("another week, another place, and a day the studio is closed", async () => {
    const { page } = await openMember("timetable", { place: "L2" });
    await press(control(page, "Next week"));
    await press(control(page, "Next week"));
    expect(textOf(page.querySelector('.week section[aria-label="Sat 31 Oct"]'))).toContain("Closed" + "Reformationstag (public holiday)");
    await press(control(page, "Location: Winterhude"));
    await press(control(page, "Ottensen"));
    expect(textOf(page.querySelector(".pageh"))).toContain("Showing Ottensen");
  });
});

describe("standing in the way", () => {
  it("is said once, at the top, with when it ends or what to do", async () => {
    expect(textOf((await openMember("timetable", { as: "yusuf" })).page)).toContain("Booking blocked until Mon 19 Oct");
    expect(textOf((await openMember("timetable", { as: "ingrid" })).page)).toContain("Paused until Mon 30 Nov");
    expect(textOf((await openMember("timetable", { as: "hannah" })).page)).toContain("Starts on Wed 28 Oct");
    expect(textOf((await openMember("timetable", { as: "moritz-engel" })).page)).toContain("Pay €92.00 to book again");
  });
  it("the studio can't be reached: said in place of the screen, with a way to try again", async () => {
    const { page, world } = await openMember("timetable", { as: "lena", offline: true });
    expect(textOf(page)).toContain("Can't reach the studio");
    world.offline = false;
    await press(control(page, "Try again"));
    expect(page.querySelectorAll("article").length).toBeGreaterThan(0);
  });
  it("a studio that asks for a pause is not one that can't be reached", async () => {
    const { page, world } = await openMember("timetable", { as: "lena", offline: "busy" });
    expect(textOf(page)).toContain("Too much was asked at once");
    expect(textOf(page)).toContain("Wait a minute, then try again.");
    expect(textOf(page)).not.toContain("Can't reach the studio");
    world.offline = false;
    await press(control(page, "Try again"));
    expect(page.querySelectorAll("article").length).toBeGreaterThan(0);
  });
  it("while Adminium has no booking door, nothing offers to book and the page says whom to ask", async () => {
    const { page } = await openMember("timetable", { as: "lena", without: ["book", "list"] });
    expect(has(page, /^Book /)).toBe(false);
    expect(has(page, /waiting list/)).toBe(false);
    expect(textOf(page)).toContain("This is not open online yet. Ask the studio: hallo@hafenlicht.example");
  });
});

it("reads right to left in Arabic, with the times as they are", async () => {
  const { page } = await openMember("timetable", { as: "daniel", locale: "ar-EG" });
  expect(page.querySelector(".fs")!.getAttribute("dir")).toBe("rtl");
  expect(textOf(page.querySelector(".peek"))).toContain("يفتح الحجز لك السبت 17 أكتوبر، 12:00");
});
