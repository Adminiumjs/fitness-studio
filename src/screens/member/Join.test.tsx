// @vitest-environment happy-dom
/** What a price list and a contract must say before anybody presses the button, and what the press does. */
import { BUTTON_WORDS } from "@adminiumjs/legal-kit";
import { afterEach, describe, expect, it } from "vitest";

import { MESSAGES } from "../../i18n/messages.ts";
import { clean, control, field, has, openMember, press, textOf, type } from "../../testing/render.tsx";

afterEach(clean);
const main = (page: HTMLElement) => page.querySelector<HTMLElement>("main")!;
const facts = (page: HTMLElement) => textOf(page.querySelector("[data-facts]"));

describe("the prices", () => {
  it("say every fixed cost of a plan, its minimum term and what that comes to", async () => {
    const { page } = await openMember("prices");
    const plan = textOf(control(page, "Join Unlimited 12").closest("article"));
    for (const words of ["€119.00 a month", "Joining fee €39.00", "Minimum 12 months", "Total for the minimum term €1,467.00", "Then monthly, one month's notice", "All locations", "Pause: 2 times a year, 1–2 months, €15.00 each"]) expect(plan).toContain(words);
    expect(textOf(control(page, "Buy Reformer Five").closest("article"))).toContain("5 classes · valid 12 months from the first class · Reformer classes · Ottensen only");
    expect(textOf(main(page))).toContain("Sold by Hafenlicht Studio. Prices include 19% VAT.");
  });
  it("offer nothing to buy while Adminium can't sell it", async () => {
    const { page } = await openMember("prices", { without: ["sell", "join"] });
    expect(has(page, /^(Buy|Join) /)).toBe(false);
    expect(textOf(main(page))).toContain("€119.00");
  });
  it("a teenager whose guardian pays is told so, with no price", async () => {
    const { page } = await openMember("prices", { as: "lotta" });
    expect(textOf(main(page))).toContain("Jana buys and pays for you");
    expect(textOf(main(page))).not.toMatch(/€/);
  });
});

describe("the contract", () => {
  it("the early start is unticked, and the page says what each choice means", async () => {
    const { page } = await openMember("join", { as: "tim", rest: "p-unlimited-12" });
    const tick = field(page, /^I expressly ask for my membership to start/);
    expect(tick.checked).toBe(false);
    expect(textOf(page.querySelector("[data-early]"))).toContain("Your membership starts on Fri 30 Oct. You can book from then.");
    expect(facts(page)).toContain("12 months, to Fri 29 Oct 2027");
    await press(tick);
    expect(textOf(page.querySelector("[data-early]"))).toContain("Starts today. If you withdraw within 14 days you pay for the days used.");
    expect(facts(page)).toContain("12 months, to Thu 14 Oct 2027");
  });
  it("the key facts stand right above the button, with the total for the minimum term", async () => {
    const { page } = await openMember("join", { as: "tim", rest: "p-unlimited-12" });
    const button = control(main(page), "Join and pay");
    expect(button.previousElementSibling?.hasAttribute("data-facts")).toBe(true);
    for (const words of ["Price€119.00 a month", "Joining fee€39.00, once", "Total for the minimum term€1,467.00", "How to end it“Cancel a contract” at the foot of every page", "How to withdrawWithin 14 days of today"]) expect(facts(page)).toContain(words);
  });
  it("the button says that it costs money, in every language", async () => {
    const { page } = await openMember("join", { as: "tim", rest: "p-unlimited-12", locale: "de-DE" });
    expect(has(main(page), "zahlungspflichtig abschließen")).toBe(true);
    for (const [tag, words] of Object.entries(MESSAGES)) expect(words["join.doBuy"], tag).toBe(BUTTON_WORDS[tag as "en-US"].buy);
    for (const words of Object.values(MESSAGES)) expect(words["join.do"]).not.toMatch(/€|\{/);
  });
  it("health answers have their own unticked consent, and joining goes on without it", async () => {
    const { page, world } = await openMember("join", { as: "tim", rest: "p-unlimited-12" });
    expect(field(page, /^I explicitly agree/).checked).toBe(false);
    expect(textOf(main(page))).toContain("Joining doesn't depend on it.");
    await type(field(page, "Type your full name to sign"), "Tim Berger");
    await press(control(main(page), "Join and pay"));
    expect(textOf(main(page))).toContain("You joined Unlimited 12");
    expect(textOf(main(page))).toContain("It starts on Fri 30 Oct.");
    expect((await world.wallet()).memberships).toMatchObject([{ state: "scheduled", startsOn: "2026-10-30" }]);
    expect((await world.account()).health).toMatchObject({ given: null });
  });
  it("nothing is sent while the house rules are unsigned", async () => {
    const { page, world } = await openMember("join", { as: "tim", rest: "p-unlimited-12" });
    await press(control(main(page), "Join and pay"));
    expect(textOf(main(page))).toContain("Sign the house rules with your full name first.");
    expect((await world.wallet()).memberships).toEqual([]);
  });
  it("direct debit: the first debit, the next ones and the notice, before leaving for the mandate; no bank field anywhere", async () => {
    const { page } = await openMember("join", { as: "daniel", rest: "p-unlimited-12" });
    await press(field(page, /^GoCardless/));
    await press(control(main(page), "Join and pay"));
    expect(textOf(main(page))).toContain("First debit€158.00 (incl. joining fee)Then€119.00 a monthNoticeBy e-mail, 3 days before each debit");
    expect(textOf(main(page))).toContain("Pausing isn't available for memberships paid by GoCardless.");
    expect(main(page).querySelectorAll("input").length).toBe(0);
  });
});

describe("a pack, a child, a link from the desk", () => {
  it("a pack says how the right to withdraw ends, and from when it can be used", async () => {
    const { page } = await openMember("join", { as: "daniel", rest: "k-ten-classes" });
    expect(textOf(main(page))).toContain("I lose my right to withdraw once all classes in the pack are used");
    expect(textOf(main(page))).toContain("Without it, your pack is usable from Fri 30 Oct.");
    expect(facts(page)).toContain("Within 14 days; the right ends once every class is used");
    expect(textOf(main(page))).not.toContain("health");
  });
  it("Jana joins for Paula: she pays, and Paula is the member", async () => {
    const { page, world } = await openMember("join", { as: "jana", rest: "p-kids-dance", forId: "paula" });
    expect(textOf(main(page))).toContain("For Paula Weber · 7You pay and sign for Paula");
    expect(textOf(main(page))).toContain("use Paula Weber's answers");
    await press(control(main(page), "Join and pay"));
    expect(world.memberships.at(-1)).toMatchObject({ member: "paula", payer: "jana", plan: "kids-dance" });
  });
  it("somebody without a child is led to add one first", async () => {
    const { page } = await openMember("join", { as: "tim", rest: "p-kids-dance" });
    expect(textOf(main(page))).toContain("Add your child first");
  });
  it("what the desk prepared opens for the person it was prepared for, and nobody else", async () => {
    const { page } = await openMember("join", { as: "tim", rest: "l-pl-five" });
    expect(textOf(main(page))).toContain("Hafenlicht Studio's desk prepared this for you: Five Classes, €120.00.Prepared Thu 15 Oct, 11:05");
    expect(textOf(main((await openMember("join", { as: "daniel", rest: "l-pl-five" })).page))).toContain("This page isn't here");
  });
});

describe("each country's facts", () => {
  it("the United Kingdom: what renews, the first charge, the total, how to end it, the reminders, the cooling-off", async () => {
    const { page } = await openMember("join", { as: "tim", rest: "p-unlimited-12", profile: "uk" });
    const text = facts(page);
    for (const words of ["Before you join: the key facts", "It continuesuntil you end it.", "First full charge€158.00 on Fri 30 Oct 2026 (€119.00 + joining fee €39.00)", "Minimum total€1,467.00 if you do nothing", "or e-mail hallo@hafenlicht.example", "the first by Fri 23 Apr 2027", "Cooling-off14 days: until Thu 29 Oct 2026."]) expect(text).toContain(words);
  });
  it("the United States: no early start to ask for; it starts today, and says how to end it", async () => {
    const { page } = await openMember("join", { as: "tim", rest: "p-unlimited-12", profile: "us" });
    expect(page.querySelector("[data-early]")).toBeNull();
    expect(facts(page)).toContain("€158.00 on Thu 15 Oct 2026");
    expect(facts(page)).not.toContain("Cooling-off");
  });
});
