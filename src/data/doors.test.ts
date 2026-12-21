/** The doors a live install does not have yet: each names its reason, throws when called, and never answers as if it worked. */
import type { PublicClient } from "@adminiumjs/public-client";
import { describe, expect, it } from "vitest";

import { PENDING } from "../manifest/pending.ts";
import { DOOR_IDS, DOORS, isLive, type DoorId } from "./doors.ts";
import { liveSource } from "./live.ts";
import { WaitingDoor, type Booking, type MemberPort } from "./port.ts";
import type { Raw } from "./raw.ts";

const why = (door: DoorId) => (DOORS[door] as { waits?: string }).waits;
const never = () => Promise.reject(new Error("the page asked Adminium for a door it does not have"));
const port = liveSource({ config: never, signedInAs: async () => null } as unknown as PublicClient, { send: never } as Raw, { zone: "UTC", offsetMs: 0, currency: "EUR" });
const booking = { id: "1", sessionId: "1", forId: null } as Booking;

const CALLS: Record<DoorId, ((p: MemberPort) => Promise<unknown>)[]> = {
  book: [(p) => p.mayBook("1", null), (p) => p.book({ sessionId: "1", forId: null, with: { holding: "1" }, spotId: null, price: null, key: "k" }), (p) => p.mayCancel(booking), (p) => p.cancel(booking, { outcome: "free", way: "pack", used: null, fee: null, until: null, excusable: false }, false)],
  excuse: [],
  list: [(p) => p.joinList("1", null, "k"), (p) => p.offer("1"), (p) => p.passOffer("1"), (p) => p.leaveList({ id: "1", sessionId: "1", forId: null } as never)],
  pass: [(p) => p.pass(null)],
  sign: [(p) => p.sign(1, "Tim Berger", null)],
  feed: [(p) => p.feed(), (p) => p.resetFeed()],
  sell: [(p) => p.joinTerms({ what: { pack: "1" }, forId: null }), (p) => p.join({ what: { link: "1" }, forId: null }, { service: "stripe", early: false, signature: null, health: null })],
  join: [(p) => p.joinTerms({ what: { plan: "1" }, forId: null }), (p) => p.join({ what: { plan: "1" }, forId: null }, { service: "stripe", early: false, signature: null, health: null })],
  pause: [(p) => p.mayPause("1"), (p) => p.pause("1", 1)],
  child: [],
  family: [(p) => p.addChild("Paula Weber", "2019-05-02"), (p) => p.inviteTeen("1", "a@example.com"), (p) => p.inviteGuardian("a@example.com")],
  health: [(p) => p.saveHealth("x"), (p) => p.dropHealth()],
  proof: [(p) => p.proof("1"), (p) => p.sendProof("1", new File([], "a.pdf"))],
  age: [(p) => p.confirmAge(true), (p) => p.saveBorn("1990-01-01", null)],
};

describe("a door that waits", () => {
  it("says why, in the list of what waits for Adminium", () => {
    for (const door of DOOR_IDS) if (!isLive(door)) expect(PENDING.map((p) => p.id), door).toContain(why(door));
  });
  for (const door of DOOR_IDS) {
    if (isLive(door)) continue;
    it(`${door}: every call says so, and asks Adminium nothing`, async () => {
      for (const call of CALLS[door]) await expect(call(port)).rejects.toBeInstanceOf(WaitingDoor);
      expect(port.has(door)).toBe(false);
    });
    it.todo(`${door} on a live install (waits for "${why(door)!}")`);
  }
});
