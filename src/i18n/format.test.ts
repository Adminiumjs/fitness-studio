/** Days and times on the studio's clock, as the boards write them. */
import { describe, expect, it } from "vitest";

import { addDays, dayIn, formatFor, instantIn, lastDayIn, mondayOf } from "./format.ts";
import { ordinal } from "./ordinal.ts";

const ZONE = "Europe/Berlin";
const six = instantIn("2026-10-15", "18:00", ZONE);

describe("a moment", () => {
  it("is read in the studio's zone, whatever the device's", () => {
    expect(six).toBe("2026-10-15T16:00:00.000Z");
    expect(dayIn("2026-10-15T22:30:00Z", ZONE)).toBe("2026-10-16");
    // The night the clocks go back: 09:00 is winter time already.
    expect(instantIn("2026-10-25", "09:00", ZONE)).toBe("2026-10-25T08:00:00.000Z");
  });
  it("that ends something at midnight leaves the day before as its last", () => {
    expect(lastDayIn("2027-01-11T23:00:00Z", ZONE)).toBe("2027-01-11");
    expect(lastDayIn("2027-01-22T14:57:00Z", ZONE)).toBe("2027-01-22");
    expect(lastDayIn("2027-01-11", ZONE)).toBe("2027-01-11");
  });
  it("reads as the boards write it", () => {
    const en = formatFor("en-US", ZONE, "EUR");
    expect(en.when(six)).toBe("Thu 15 Oct, 18:00");
    expect(en.date("2027-10-14")).toBe("14 Oct 2027");
    expect(en.dayYear("2027-10-11")).toBe("Mon 11 Oct 2027");
    expect(en.money(1467)).toBe("€1,467.00");
    const de = formatFor("de-DE", ZONE, "EUR");
    expect(de.day("2026-10-29")).toBe("Do., 29. Okt.");
    expect(de.money(119).replace(/\s/g, " ")).toBe("119,00 €");
    const ar = formatFor("ar-EG", ZONE, "EUR");
    expect(ar.when(six)).toBe("الخميس 15 أكتوبر، 18:00");
    expect(ar.day("2026-10-17")).toBe("السبت 17 أكتوبر");
  });
});
describe("a day", () => {
  it("moves by whole days across a clock change, and a week starts on Monday", () => {
    expect(addDays("2026-10-24", 2)).toBe("2026-10-26");
    expect(mondayOf("2026-10-18")).toBe("2026-10-12");
    expect(mondayOf("2026-10-12")).toBe("2026-10-12");
  });
});
it("a place in a line, as each language writes it", () => {
  expect([1, 2, 3, 4, 11, 22].map((n) => ordinal("en-US", n))).toEqual(["1st", "2nd", "3rd", "4th", "11th", "22nd"]);
  expect(ordinal("de-DE", 2)).toBe("2.");
  expect(ordinal("fr-FR", 1)).toBe("1er");
});
