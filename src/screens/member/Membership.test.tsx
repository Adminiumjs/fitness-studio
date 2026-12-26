// @vitest-environment happy-dom
/** What somebody holds and owes, each state in its words, and only the buttons that are theirs. */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Refused } from "../../data/port.ts";
import type { SampleWorld } from "../../data/sample-world.ts";
import { app } from "../../state/app.ts";
import { clean, control, dialog, field, has, openMember, press, settle, textOf } from "../../testing/render.tsx";

afterEach(clean);
const main = (page: HTMLElement) => page.querySelector<HTMLElement>("main")!;
const open = async (as: string, more = {}) => {
  const opened = await openMember("membership", { as, ...more });
  return { ...opened, text: textOf(main(opened.page)) };
};

describe("a membership says where it stands", () => {
  it.each([
    ["daniel", "Active · paid through Mon 2 NovCard on Stripe's page · renews on the 3rdMinimum term to Tue 2 Feb 2027 · then one month's notice"],
    ["ingrid", "Paused until Mon 30 Nov"],
    ["ingrid", "Pause Sun 11 Oct – Mon 30 Nov · fee €15.00 paid Mon 5 Oct · 1 of 2 pauses this year"],
    ["hannah", "Starts Wed 28 Oct"],
    ["hannah", "First charge €89.00 on Wed 28 Oct · joined online Tue 13 Oct, 21:16"],
    ["ben", "You cancelled Thu 1 Oct, 19:48. You can book until Sat 31 Oct."],
    ["greta", "SEPA mandate MD-THFBLFTT · next debit Mon 2 Nov · By e-mail, 3 days before each debit"],
    ["greta", "Minimum term to Fri 31 Jul 2026 (passed)"],
    ["moritz-engel", "Payment due"],
  ])("%s", async (who, words) => {
    expect((await open(who)).text).toContain(words);
  });
  it("pausing isn't offered where the payment service can't, and the page says so", async () => {
    const { page, text } = await open("ilse-wulf");
    expect(text).toContain("Pausing isn't available for memberships paid by GoCardless. Ask the studio.");
    expect(has(page, "Pause my membership")).toBe(false);
  });
});

describe("whose buttons they are", () => {
  it("Jana manages her own plan and the one she pays for Paula", async () => {
    const { text } = await open("jana");
    expect(text).toContain("Kids Dance · for Paula");
    expect(text).toContain("Five Classes · for Lotta3 of 5 left · until 16 Oct 2027");
  });
  it("Lotta sees what was bought for her, and no button to manage, pay or cancel", async () => {
    const { page, text } = await open("lotta");
    expect(text).toContain("Classes for youFrom Jana, for youFive Classes3 of 5 left · until 16 Oct 2027");
    expect(text).toContain("Jana also does the paying and cancelling.");
    expect(main(page).querySelectorAll("button, a").length).toBe(0);
  });
});

describe("what is owed", () => {
  it("a fee not sent yet has no pay button; one that was has", async () => {
    const marco = await open("marco");
    expect(marco.text).toContain("The studio can still drop the fee until Fri 16 Oct, 07:50. After that you get the pay link.");
    expect(has(marco.page, /^Pay /)).toBe(false);
    const yusuf = await open("yusuf");
    expect(yusuf.text).toContain("Pay link sent Tue 13 Oct, 07:50.");
    expect(yusuf.text).toContain("You can show us that we lost nothing, or much less.");
    await press(control(yusuf.page, "Pay the flat fee of €10.00 for Reformer Flow"));
    expect(textOf(main(yusuf.page))).toContain("Nothing to pay.");
  });
  it("a debit that came back: what for, the bank's charge, and that booking waits for it", async () => {
    const { page, text } = await open("moritz-engel");
    expect(text).toContain("A debit was returned: €89.00, plus €3.00 that your bank charged us. Pay it to book again.");
    await press(control(page, "Pay €92.00"));
    expect(textOf(main(page))).not.toContain("was returned");
  });
});

describe("what is owed where nothing can be paid online", () => {
  const unpaid = { prepare: (world: SampleWorld) => { const read = world.wallet.bind(world); world.wallet = async () => ({ ...(await read()), payOnline: false }); } };
  it("a fee: no button that fails, no link that never came, and who to ask", async () => {
    const yusuf = await open("yusuf", unpaid);
    expect(yusuf.text).toContain("Flat fee €10.00");
    expect(yusuf.text).toContain("Please ask the studio how to pay.");
    expect(yusuf.text).toContain("You can show us that we lost nothing, or much less.");
    expect(yusuf.text).not.toContain("Pay link sent");
    expect(has(yusuf.page, /^Pay /)).toBe(false);
    const marco = await open("marco", unpaid);
    expect(marco.text).toContain("The studio can still drop the fee until Fri 16 Oct, 07:50. After that it is to pay.");
    expect(marco.text).not.toContain("pay link");
  });
  it("a debit that came back is said with its amounts, and who to ask", async () => {
    const { page, text } = await open("moritz-engel", unpaid);
    expect(text).toContain("A debit was returned: €89.00, plus €3.00 that your bank charged us. Pay it to book again.Please ask the studio how to pay.");
    expect(has(page, /^Pay €/)).toBe(false);
  });
  it("switched off since the page was read: the press says who to ask, not to try again", async () => {
    const { page } = await open("yusuf", { prepare: (world: SampleWorld) => { world.pay = async () => { throw new Refused({ why: "ask" }); }; } });
    await press(control(page, "Pay the flat fee of €10.00 for Reformer Flow"));
    expect(textOf(page)).toContain("Please ask the studio how to pay.");
    expect(textOf(page)).not.toContain("Try again");
  });
});

describe("a new price", () => {
  it("nothing changes without a yes: both answers stand side by side, and keeping says what may follow", async () => {
    const { page, text, world } = await open("ella");
    expect(text).toContain("Eight a Month will cost €95.00 from Tue 1 Dec. Accept the new price, or keep €89.00");
    await press(control(page, "Keep my price"));
    expect(textOf(main(page))).toContain("You keep €89.00.");
    expect(world.memberships.find((m) => m.id === "m014")!.price).toBe(89);
  });
  it("accepted", async () => {
    const { page } = await open("ella");
    await press(control(page, "Accept"));
    expect(textOf(main(page))).toContain("Accepted. Eight a Month costs €95.00 from Tue 1 Dec.");
  });
});

describe("the pause sheet", () => {
  it("says how many are left, from when, until when, the fee, and that the minimum term stays", async () => {
    const { page, world } = await open("felipe");
    await press(control(page, "Pause my membership"));
    const text = textOf(dialog());
    for (const words of ["Pauses a year2 · 2 left", "at your next renewal, Thu 12 Nov", "Pause feePaid before the pause starts€15.00", "Your minimum term still ends on Mon 11 Oct 2027.", "Ask at least 7 days before it starts. No classes and no charges while paused."]) expect(text).toContain(words);
    await press(field(dialog(), /^2 months/));
    await press(control(dialog(), "Pay €15.00 and pause"));
    expect(world.memberships.find((m) => m.id === "m008")!.pause).toMatchObject({ from: "2026-11-12", until: "2027-01-11" });
  });
  it("isn't there while Adminium has no such door", async () => {
    expect(has((await open("felipe", { without: ["pause"] })).page, "Pause my membership")).toBe(false);
  });
});

describe("the two ways out", () => {
  it("cancelling is always there; withdrawing for fourteen days", async () => {
    const felipe = await open("felipe");
    expect(felipe.text).toContain("Withdraw from contractWithin 14 days of buying or joining online · until Mon 26 Oct");
    const daniel = await open("daniel");
    expect(daniel.text).not.toContain("Withdraw from contract");
    await press(control(main(daniel.page), "Cancel a contract"));
    expect(app.get().view).toBe("cancel");
  });
  it("after a withdrawal: what comes back, by when, and that it did", async () => {
    const { text } = await open("nora");
    expect(text).toContain("Refund €198.00 by Tue 27 Oct");
    expect(text).toContain("Refunded Wed 14 Oct, 10:40, the same way you paid.");
    expect(text).toContain("Ended Tue 13 Oct, 18:22 · withdrawn");
  });
});

describe("a pack Offers has no count of", () => {
  it("reads as bought, with nothing said of what is left, and isn't offered for a booking", async () => {
    const { world } = await open("lena");
    const wallet = await world.wallet();
    const pack = wallet.packs[0]!;
    vi.spyOn(world, "wallet").mockResolvedValue({ ...wallet, packs: [{ ...pack, name: "Autumn Ten", classes: 10, left: null, state: "unknown", forName: null, from: null }] });
    await act(async () => app.set({ view: "classes" }));
    await settle();
    expect(textOf(document.querySelector("main")!)).not.toContain("Autumn Ten");
    await act(async () => app.set({ view: "membership" }));
    await settle();
    const text = textOf(document.querySelector("main")!);
    expect(text).toContain("Autumn Ten10 classes, bought");
    expect(text).not.toContain("No packs");
  });
});
