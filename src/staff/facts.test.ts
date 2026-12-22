/** What the staff pages go by while a studio has no settings row yet: each column's own default, no zeros. */
import { describe, expect, it } from "vitest";

import { TABLES } from "../manifest/tables.ts";
import { BEFORE_SETTINGS, setting } from "./facts.ts";

describe("a studio without settings", () => {
  it("goes by what the manifest has", () => {
    const said = Object.fromEntries(TABLES.find((t) => t.ref === "settings")!.columns.filter((c) => c.default !== undefined && c.default !== "now").map((c) => [c.ref, c.default]));
    expect(BEFORE_SETTINGS).toEqual(said);
  });
  it("still counts hours, and still has no row of its own", () => {
    expect(setting({ settings: BEFORE_SETTINGS } as never, "fee_waive_hours")).toBe(24);
    expect(BEFORE_SETTINGS["id"]).toBeUndefined();
  });
});
