/** A sign-in outlives a reload and the trip to the payment page, and nothing more. */
import { expect, it } from "vitest";

import { keptSession } from "./kept-session.ts";

const store = () => {
  const kept = new Map<string, string>();
  return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
};
const HELD = { token: "a-token", expiresAt: 5 } as never;

it("is there after a reload, for the same studio's key alone, and gone once signed out", () => {
  const tab = store();
  expect(keptSession("pk_one", tab).session).toBeUndefined();
  keptSession("pk_one", tab).onSessionChange(HELD);
  expect(keptSession("pk_one", tab).session).toEqual(HELD);
  expect(keptSession("pk_two", tab).session).toBeUndefined();
  keptSession("pk_one", tab).onSessionChange(null);
  expect(tab.kept.size).toBe(0);
});
it("breaks nothing where the browser keeps nothing, or keeps something else", () => {
  const full = { getItem: () => "{not ours", setItem: () => { throw new Error("full"); }, removeItem: () => undefined };
  const { session, onSessionChange } = keptSession("pk", full);
  expect(session).toBeUndefined();
  expect(() => onSessionChange(HELD)).not.toThrow();
  expect(() => keptSession("pk", null).onSessionChange(HELD)).not.toThrow();
});
