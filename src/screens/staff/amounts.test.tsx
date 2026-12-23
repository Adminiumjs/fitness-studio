// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";

import { clean, control, dialog, press, textOf } from "../../testing/render.tsx";
import { openStaff } from "../../testing/staff.tsx";
import type { StaffView } from "../../surface-nav.ts";

afterEach(clean);
/** Every screen of the owner's, and the ones with money on them for who else opens them. */
const SCREENS: [view: StaffView, as: string, rest?: string][] = [
  ["today", "katrin"], ["sessions", "katrin"], ["schedule", "katrin"], ["members", "katrin"], ["member", "katrin", "lena"], ["member", "katrin", "daniel"], ["member", "katrin", "svenja-paulsen"], ["pricelist", "katrin"], ["places", "katrin", "kinds"],
  ["instructors", "katrin"], ["reports", "katrin"], ["settings", "katrin"], ["setup", "katrin", "3"], ["mypay", "anna"], ["pricelist", "mia"],
];

describe("amounts, as numbers (SQLite) and as text (PostgreSQL, MySQL)", () => {
  it.each(SCREENS)("%s says the same for %s %s", async (view, as, rest) => {
    const drawn = async (text: boolean) => textOf((await openStaff(view, as, { ...(rest === undefined ? {} : { rest }), text })).page);
    // Drawn once before: a part that is loaded on its own is there the second time.
    await drawn(false);
    const plain = await drawn(false);
    expect(plain.length).toBeGreaterThan(200);
    expect(await drawn(true)).toBe(plain);
  });
  it("says what a single class was paid with, and how much", async () => {
    for (const text of [false, true]) {
      const port = (await openStaff("today", "katrin", { text })).port;
      const single = (await port.rows("bookings")).find((b) => b["way"] === "single" && Number(b["list_price"]) > 0)!;
      const { page } = await openStaff("session", "katrin", { rest: String(single["session_id"]), text });
      expect(textOf(page)).toMatch(/Single price €\d+\.\d\d/);
    }
  });
  it("fills the sheets of a plan, a pack and a single price", async () => {
    for (const name of ["Change Flex Unlimited", "Change Ten Classes", "Change Reformer drop-in"]) {
      const values = async (text: boolean) => { await press(control((await openStaff("pricelist", "katrin", { text })).page, name)); return [...dialog().querySelectorAll("input")].map((i) => i.value); };
      expect(await values(true)).toEqual(await values(false));
    }
  });
});
