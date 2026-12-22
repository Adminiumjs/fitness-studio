/** The doors a live install does not have yet: each names its reason, throws when called, and never answers as if it worked. */
import type { PublicClient } from "@adminiumjs/public-client";
import { describe, expect, it } from "vitest";

import { PENDING } from "../manifest/pending.ts";
import { DOOR_IDS, DOORS, isLive, type DoorId } from "./doors.ts";
import { liveSource } from "./live.ts";
import { WaitingDoor, type MemberPort } from "./port.ts";
import type { Raw } from "./raw.ts";

const why = (door: DoorId) => (DOORS[door] as { waits?: string }).waits;
const never = () => Promise.reject(new Error("the page asked Adminium for a door it does not have"));
const port = liveSource({ config: never, signedInAs: async () => null } as unknown as PublicClient, { send: never } as Raw, { zone: "UTC", offsetMs: 0, currency: "EUR" });

const CALLS: Partial<Record<DoorId, ((p: MemberPort) => Promise<unknown>)[]>> = {
  list: [(p) => p.joinList("1", null, "k"), (p) => p.offer("1"), (p) => p.passOffer("1"), (p) => p.leaveList({ id: "1", sessionId: "1", forId: null } as never)],
  intro: [(p) => p.book({ sessionId: "1", forId: null, with: { pack: "1" }, spotId: null, price: null, key: "k" })],
};

describe("a door that waits", () => {
  it("says why, in the list of what waits for Adminium", () => {
    for (const door of DOOR_IDS) if (!isLive(door)) expect(PENDING.map((p) => p.id), door).toContain(why(door));
  });
  for (const door of DOOR_IDS) {
    if (isLive(door)) continue;
    it(`${door}: every call says so, and asks Adminium nothing`, async () => {
      expect(CALLS[door]?.length).toBeGreaterThan(0);
      for (const call of CALLS[door]!) await expect(call(port)).rejects.toBeInstanceOf(WaitingDoor);
      expect(port.has(door)).toBe(false);
    });
    it.todo(`${door} on a live install (waits for "${why(door)!}")`);
  }
});
