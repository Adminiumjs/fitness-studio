import { describe, expect, it } from "vitest";

import { TABLES } from "../manifest/tables.ts";
import { dropInsOf, houseOf, packsOf, plansOf, sessionOf, typedPicture, type Row } from "./rows.ts";
import { wireRows } from "./sample-rows.ts";

const all = wireRows();
const of = (table: string): Row[] => all.get(table) as Row[];
const AMOUNTS = new Map(TABLES.map((t) => [t.ref, t.columns.filter((c) => c.type === "money" || c.type === "decimal").map((c) => c.ref)]));
/** As PostgreSQL and MySQL hand an amount out. */
const text = (table: string): Row[] => of(table).map((r) => ({ ...r, ...Object.fromEntries((AMOUNTS.get(table) ?? []).filter((c) => typeof r[c] === "number").map((c) => [c, (r[c] as number).toFixed(4)])) }));

describe("what a member's page reads from rows", () => {
  it("has the same prices whether a database gives numbers or text", () => {
    const read = (rows: (table: string) => Row[]) => ({
      plans: plansOf({ membership_plans: rows("membership_plans"), plan_class_types: rows("plan_class_types"), plan_locations: rows("plan_locations") }),
      packs: packsOf({ pack_products: rows("pack_products"), class_groups: rows("class_groups"), class_types: rows("class_types") }),
      dropIns: dropInsOf(rows("drop_ins")),
      house: houseOf({ locations: rows("locations"), rooms: rows("rooms"), spots: rows("spots"), class_types: rows("class_types"), drop_ins: rows("drop_ins"), instructors: rows("instructors"), closures: rows("closures") }),
    });
    const plain = read(of);
    expect(read(text)).toEqual(plain);
    expect([...plain.plans, ...plain.packs, ...plain.dropIns].every((x) => x.price > 0)).toBe(true);
  });
  it("counts no spot out of order as a free place, and every place where no spot is picked", () => {
    const free = (usable: unknown) => sessionOf({ ...of("sessions")[0]!, places: 10, online_places: 10, booked: 4, booked_online: 4, offered: 0, usable }).free;
    expect([free(8), free("8"), free(null), free(12), free(3)]).toEqual([4, 4, 6, 6, 0]);
  });
  it("draws a picture an owner uploaded or linked, and never a file's bare name as an address", () => {
    const at = (picture: unknown) => typedPicture("class_types", { id: 1, picture }, "picture");
    expect([at("https://studio.example/flow.jpg"), at("file_01HZZZZZZZZZZZZZZZZZZZZZZZ"), at("javascript:alert(1)"), at(null)]).toEqual(["https://studio.example/flow.jpg", null, null, null]);
    const house = houseOf({ locations: [], rooms: [], spots: [], class_types: of("class_types").slice(0, 1), drop_ins: [], instructors: of("instructors").slice(0, 1), closures: [] }, (table, _row, column) => `${table}/${column}`);
    expect([house.types[0]!.picture, house.instructors[0]!.photo]).toEqual(["class_types/picture", "instructors/photo"]);
  });
  it("says a pack is good for every class only where its group holds them all", () => {
    const group = of("pack_products").find((p) => p["covers"] === "type")!["group_id"];
    const name = of("class_groups").find((g) => g["id"] === group)!["name"];
    const covers = (class_types: Row[]) => packsOf({ pack_products: of("pack_products").filter((p) => p["covers"] === "type"), class_groups: of("class_groups"), class_types })[0]!.covers;
    expect(covers(of("class_types"))).toBeNull();
    const out = of("class_types").find((k) => k["kind"] === "class");
    expect(covers(of("class_types").map((k) => (k === out ? { ...k, wide_group_id: null } : k)))).toBe(name);
  });
});
