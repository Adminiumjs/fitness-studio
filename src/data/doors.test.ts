/** The doors: every one is there on a live install, and one that is ever missing again names its reason and pretends nothing. */
import { describe, expect, it } from "vitest";

import { PENDING } from "../manifest/pending.ts";
import { STAFF_DOOR_IDS, STAFF_DOORS } from "../staff/desk.ts";
import { DOOR_IDS, DOORS, isLive } from "./doors.ts";
import { WaitingDoor } from "./port.ts";
import { SampleWorld } from "./sample-world.ts";

describe("what waits for Adminium", () => {
  it("is named by the door that waits, on both sides, and by nothing else", () => {
    const waits = [...DOOR_IDS.map((d) => (DOORS[d] as { waits?: string }).waits), ...STAFF_DOOR_IDS.map((d) => (STAFF_DOORS[d] as { waits?: string }).waits)].filter((w) => w !== undefined);
    expect([...new Set(waits)].sort()).toEqual(PENDING.map((p) => p.id).sort());
  });
  it("is nothing today", () => {
    expect(DOOR_IDS.filter((d) => !isLive(d))).toEqual([]);
    expect(PENDING).toEqual([]);
  });
  it("a door shut on this page throws, and never answers as if it worked", async () => {
    const world = new SampleWorld({ without: ["list"] });
    expect(world.has("list")).toBe(false);
    await expect(world.joinList("1", null)).rejects.toBeInstanceOf(WaitingDoor);
  });
});
