import { describe, expect, it } from "vitest";

import { moved, placed, slotOf } from "./groups.ts";

const groups = [{ id: "1", name: "Every class" }, { id: "2", name: "Reformer" }, { id: "3", name: "Mat" }, { id: "4", name: "New" }];
const kinds = [
  { id: "a", name: "Reformer Flow", group_id: "2", wide_group_id: "1" },
  { id: "b", name: "Mat Pilates", group_id: "3", wide_group_id: "1" },
  { id: "c", name: "Barre", group_id: null, wide_group_id: "1" },
  { id: "d", name: "Yoga", group_id: "3", wide_group_id: null },
  { id: "e", name: "Stretch", group_id: null, wide_group_id: null },
];
const joins = (group: string | null, wanted: string[], packs: Record<string, unknown>[] = []) => moved(group, "New", new Set(wanted), kinds, packs, groups);

describe("groups of classes", () => {
  it("stays in the column it was first used in, a pack's word first", () => {
    expect([slotOf("1", kinds, []), slotOf("2", kinds, []), slotOf("4", kinds, [])]).toEqual(["wide_group_id", "group_id", null]);
    expect(slotOf("4", kinds, [{ covers: "type", group_id: 4 }])).toBe("wide_group_id");
    expect(slotOf("4", kinds, [{ covers: "item", group_id: 4 }])).toBeNull();
  });
  it("puts a new group where every class ticked has room", () => {
    expect(joins(null, ["c", "e"])).toEqual({ slot: "group_id", add: ["c", "e"], drop: [] });
    expect(joins(null, ["d", "e"])).toEqual({ slot: "wide_group_id", add: ["d", "e"], drop: [] });
    expect(joins(null, [])).toMatchObject({ add: [], drop: [] });
  });
  it("adds and takes out what changed, and nothing else", () => {
    expect(joins("1", ["a", "c", "e"])).toEqual({ slot: "wide_group_id", add: ["e"], drop: [{ kind: "b", slot: "wide_group_id" }] });
  });
  it("names the class that can't be in it, and why", () => {
    expect(joins(null, ["a"])).toEqual({ why: "two", kind: "Reformer Flow", groups: ["Reformer", "Every class"] });
    expect(joins("2", ["a", "d"])).toMatchObject({ why: "both", kind: "Yoga", groups: ["Mat", "New"] });
    // One has only the first column taken, the other only the second: no column holds the group for both.
    expect(joins(null, ["c", "d"])).toMatchObject({ why: "both", kind: "Yoga", groups: ["Mat", "New"] });
  });
  it("places what is ticked for one class", () => {
    expect(placed("X", ["1", "2"], kinds, [], groups)).toEqual({ group_id: "2", wide_group_id: "1" });
    expect(placed("X", ["4", "2"], kinds, [], groups)).toEqual({ group_id: "2", wide_group_id: "4" });
    expect(placed("X", [], kinds, [], groups)).toEqual({ group_id: null, wide_group_id: null });
    expect(placed("X", ["2", "3"], kinds, [], groups)).toEqual({ why: "both", kind: "X", groups: ["Reformer", "Mat"] });
    expect(placed("X", ["1", "2", "4"], kinds, [], groups)).toMatchObject({ why: "two" });
  });
});
