import { describe, expect, it } from "vitest";

import { dayIn } from "../i18n/format.ts";
import { csvOf, figuresOf, recordsOf, small } from "./reports.ts";
import { sampleStaff } from "./sample.ts";

const dayOf = (at: string) => dayIn(at, "Europe/Berlin");
const figures = async (as: string, place: string | null) => figuresOf(await recordsOf(sampleStaff(as)), place, dayOf);

describe("the studio's figures", () => {
  it("counts the whole studio's", async () => {
    const f = await figures("katrin", null);
    expect(f.weeks.map((w) => [w.week, w.total])).toEqual([[36, 304], [37, 369], [38, 370], [39, 372], [40, 374], [41, 341], [42, 184]]);
    expect(f.intro).toMatchObject({ sold: 14, converted: 5 });
    expect(f.total).toEqual([12_418, 6_722]);
    expect(f.byPlace.map((x) => x.amounts)).toEqual([[6_975, 3_368], [5_443, 3_354]]);
    expect(f.retention.map((r) => [r.active, r.fresh])).toEqual([[92, 6], [99, 7], [115, 17], [116, 3]]);
    expect(f.fill.slice(0, 6).map((x) => x.share)).toEqual([79, 77, 52, 55, 58, 56]);
  });
  it("gives a manager their own location's, the same as the owner sees when picking it", async () => {
    const [mine, picked] = [await figures("jonas", null), await figures("katrin", "L1")];
    expect(mine.total).toEqual([6_975, 3_368]);
    expect(picked.total).toEqual(mine.total);
    expect(picked.weeks.map((w) => w.total)).toEqual(mine.weeks.map((w) => w.total));
  });
  it("hides a group of one to four, and nobody at all is no secret", () => {
    expect([0, 1, 4, 5].map(small)).toEqual([false, true, true, false]);
  });
  it("writes a file no spreadsheet reads as a formula", () => {
    expect(csvOf([["=1+1", -3, 'a "b", c']])).toBe(`'=1+1,-3,"a ""b"", c"`);
  });
});
