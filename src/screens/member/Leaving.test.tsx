// @vitest-environment happy-dom
/** Leaving a contract: the cancel page with its five fields and nothing else, the withdrawal, and the proof page. */
import { CANCEL_PAGE_WORDS } from "@adminiumjs/legal-kit";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { contractOf } from "../../data/live.ts";
import { NotWithdrawn, TooMany } from "../../data/port.ts";
import { MESSAGES } from "../../i18n/messages.ts";
import { app } from "../../state/app.ts";
import { clean, control, field, has, openMember, press, settle, textOf, type } from "../../testing/render.tsx";

afterEach(clean);
const main = (page: HTMLElement) => page.querySelector<HTMLElement>("main")!;
const alert = (page: HTMLElement) => textOf(main(page).querySelector('[role="alert"]'));

/** Everything on the page that a person could read, fill in or press, each once. */
function parts(page: HTMLElement): string[] {
  const out: string[] = [];
  for (const el of main(page).querySelectorAll<HTMLElement>("h1, h2, h3, legend, label, input, textarea, select, button, a, p, li, img, [role]")) {
    const tag = el.tagName.toLowerCase();
    const what = el instanceof HTMLInputElement ? el.type : textOf(el);
    out.push(`${tag}:${what}`);
  }
  return out;
}

describe("the cancel page", () => {
  it("holds exactly five fields and one button, and not one element more", async () => {
    const { page } = await openMember("cancel");
    expect(parts(page)).toEqual([
      "h1:Cancel a contract",
      "legend:Type of cancellation", "label:ordinary", "input:radio", "label:extraordinary (for a serious reason)", "input:radio",
      "label:Name", "input:text",
      "label:E-mail for the confirmation", "input:email",
      "label:Which membership", "input:text",
      "legend:Preferred end date", "label:as early as possible", "input:radio", "label:on this date", "input:radio",
      "button:Cancel now",
    ]);
    expect([...main(page).querySelectorAll("[data-field]")].map((x) => x.getAttribute("data-field"))).toEqual(["kind", "name", "email", "contract", "end"]);
    // No text stands loose beside them either.
    const said = parts(page).filter((x) => !x.startsWith("input:")).map((x) => x.slice(x.indexOf(":") + 1)).join("");
    expect(textOf(main(page))).toBe(said);
  });
  it("the same for somebody signed in, with what is known filled in", async () => {
    const { page } = await openMember("cancel", { as: "daniel" });
    expect(main(page).querySelectorAll("[data-field]").length).toBe(5);
    expect(main(page).querySelectorAll("button, a").length).toBe(1);
    expect([field(page, "Name").value, field(page, "E-mail for the confirmation").value, field(page, "Which membership").value]).toEqual(["Daniel Roth", "daniel.roth@example.com", "Unlimited 12"]);
    // Two contracts: neither is guessed.
    expect(field((await openMember("cancel", { as: "jana" })).page, "Which membership").value).toBe("");
  });
  it("opens where nothing else on the page may lead away: no menu, no account", async () => {
    const { page } = await openMember("cancel", { as: "daniel" });
    expect(page.querySelector(".m-tabs, .m-nav")).toBeNull();
    expect(has(page, /^Account/)).toBe(false);
  });
  it("the button says it in every language", () => {
    expect(MESSAGES["de-DE"]!["leave.do"]).toBe("jetzt kündigen");
    expect(MESSAGES["de-DE"]!["legal.cancel"]).toBe("Verträge hier kündigen");
    for (const [tag, words] of Object.entries(MESSAGES)) expect(words["leave.do"], tag).toBe(CANCEL_PAGE_WORDS[tag as "en-US"].confirm);
  });
  it("sent: the declaration with its moment, what was typed, where the confirmation went, and a way to keep it", async () => {
    const { page } = await openMember("cancel");
    await press(field(page, /^extraordinary/));
    await type(main(page).querySelector("textarea"), "I moved to another country.");
    await type(field(page, "Name"), "Jo Maier");
    await type(field(page, "E-mail for the confirmation"), "jo@example.com");
    await type(field(page, "Which membership"), "Flex Unlimited");
    await press(field(page, "on this date"));
    await type(field(page, "Date"), "2026-12-31");
    await press(control(main(page), "Cancel now"));
    const text = textOf(main(page));
    for (const words of ["We received your cancellationThu 15 Oct, 15:40", "ReceivedThu 15 Oct, 15:40", "ReasonI moved to another country.", "NameJo Maier", "Which membershipFlex Unlimited", "Preferred end dateThu 31 Dec 2026", "We sent a confirmation to j…@example.com."]) expect(text).toContain(words);
    const print = vi.fn();
    vi.stubGlobal("print", print);
    window.print = print;
    await press(control(page, "Save as PDF / Print"));
    expect(print).toHaveBeenCalledOnce();
  });
  it("a problem is said on its field, which takes the keyboard; an empty contract is no obstacle", async () => {
    const { page } = await openMember("cancel");
    await press(control(main(page), "Cancel now"));
    expect(document.activeElement).toBe(field(page, "Name"));
    expect(textOf(main(page))).toContain("Type your name.");
    await type(field(page, "Name"), "Jo Maier");
    await type(field(page, "E-mail for the confirmation"), "jo@example.com");
    await press(control(main(page), "Cancel now"));
    expect(textOf(main(page))).toContain("We received your cancellation");
  });
  it("not reached: nothing is claimed, what was typed stays, and the e-mail way is named", async () => {
    const { page, world } = await openMember("cancel", { as: "daniel" });
    vi.spyOn(world, "cancelContract").mockRejectedValue(new Error("away"));
    await press(control(main(page), "Cancel now"));
    expect(alert(page)).toBe("This didn't reach the studio. Try again, or write to hallo@hafenlicht.example: an e-mail counts too.");
    expect(field(page, "Name").value).toBe("Daniel Roth");
  });
  it("a plan is sent by its key when its name is known, and as typed when not", () => {
    const plans = [{ id: "unl", name: "Unlimited 12" }, { id: "kids", name: "Kids Dance" }];
    expect(contractOf("unlimited  12", plans)).toEqual({ plan: "unl" });
    expect(contractOf("Kids Dance · Paula", plans)).toEqual({ plan: "kids", member: "Paula" });
    expect(contractOf("the monthly one", plans)).toEqual({ plan: "the monthly one" });
    expect(contractOf("Kids Dance · no. 2", plans)).toEqual({ plan: "Kids Dance · no. 2" });
    expect(contractOf("  ", plans)).toEqual({});
  });
});

describe("withdrawing", () => {
  it("asks for a name, the contract and an address, and for no reason", async () => {
    const { page } = await openMember("withdraw", { as: "lena" });
    expect([...main(page).querySelectorAll("label")].map(textOf)).toEqual(["Name", "Ten Classes · bought online Sat 10 Oct, 09:14€220.00 · withdraw until Sat 24 Oct", "Where we send the receipt"]);
    expect(main(page).querySelectorAll("textarea, select").length).toBe(0);
    expect(has(page, "Confirm withdrawal")).toBe(true);
    expect(MESSAGES["de-DE"]!["back.do"]).toBe("Widerruf bestätigen");
  });
  it("the receipt shows what was used and how the refund comes about", async () => {
    const { page, world } = await openMember("withdraw", { as: "lena" });
    await press(control(page, "Confirm withdrawal"));
    const text = textOf(main(page));
    for (const words of ["We received your withdrawalThu 15 Oct, 15:40", "Classes used1 of 10", "Refund€198.00 = €220.00 × 9/10", "A copy went to l…@example.com."]) expect(text).toContain(words);
    expect((await world.wallet()).withdrawals.length).toBe(1);
  });
  it("a membership: what is booked with it goes, and the days until today are the most it costs", async () => {
    const { page } = await openMember("withdraw", {
      as: "lena",
      prepare: (world) => {
        const packs = world.withdrawable.bind(world);
        world.withdrawable = async () => (await packs()).map((w) => ({ ...w, kind: "membership" as const }));
      },
    });
    expect(textOf(main(page))).toContain("Classes you have booked with it that haven’t begun are cancelled.");
    expect(textOf(main(page))).toContain("At most, you pay for the days until today.");
  });
  it("says that what is booked ahead goes with it, and why it wasn't made when it wasn't", async () => {
    const { page, world } = await openMember("withdraw", { as: "lena" });
    expect(textOf(main(page))).toContain("Classes you have booked with it that haven’t begun are cancelled.");
    const said = { busy: "Press again in a moment.", already: "You have withdrawn from this already.", closed: "You can’t withdraw from this any more" } as const;
    for (const [reason, words] of Object.entries(said)) {
      world.withdraw = async () => { throw new NotWithdrawn(reason as keyof typeof said); };
      await press(control(page, "Confirm withdrawal"));
      expect(textOf(main(page).querySelector('[role="alert"]'))).toContain(words);
    }
  });
  it("nothing left to withdraw from: said, with the way to cancel", async () => {
    const { page } = await openMember("withdraw", { as: "daniel" });
    expect(textOf(main(page))).toContain("Nothing to withdraw from");
    await press(control(main(page), "Cancel a contract"));
    expect(app.get().view).toBe("cancel");
  });
  it("needs no sign-in: three fields, no reason, and the button that says it", async () => {
    const { page } = await openMember("withdraw");
    expect([...main(page).querySelectorAll("label")].map(textOf)).toEqual(["Name", "Which contract", "Where we send the receipt"]);
    expect([...main(page).querySelectorAll("button, a")].map(textOf)).toEqual(["Confirm withdrawal"]);
    expect(main(page).querySelectorAll("textarea, select").length).toBe(0);
  });
  it("not signed in: the receipt has the moment, the reference and what was typed, and claims nothing about the contract", async () => {
    const { page, world } = await openMember("withdraw");
    await press(control(page, "Confirm withdrawal"));
    expect(textOf(main(page))).toContain("Say which contract you mean.");
    expect(document.activeElement).toBe(field(page, "Name"));
    expect(world.notices).toEqual([]);
    await type(field(page, "Name"), "Nora Kühn");
    await type(field(page, "Which contract"), "Ten Classes");
    await type(field(page, "Where we send the receipt"), "nora.kuehn@example.com");
    await press(control(page, "Confirm withdrawal"));
    const text = textOf(main(page));
    for (const words of ["We received your withdrawalThu 15 Oct, 15:40", "ReferenceWD-1001", "NameNora Kühn", "ContractTen Classes", "A copy went to n…@example.com."]) expect(text).toContain(words);
    expect(text).not.toMatch(/€/);
    expect(world.notices).toEqual([{ name: "Nora Kühn", contract: "Ten Classes", email: "nora.kuehn@example.com" }]);
  });
  it("sent too often, or not reached: said as it is, with the e-mail way", async () => {
    const { page, world } = await openMember("withdraw");
    await type(field(page, "Name"), "Nora Kühn");
    await type(field(page, "Which contract"), "Ten Classes");
    await type(field(page, "Where we send the receipt"), "nora.kuehn@example.com");
    const send = vi.spyOn(world, "withdrawNotice").mockRejectedValueOnce(new TooMany()).mockRejectedValueOnce(new Error("away"));
    await press(control(page, "Confirm withdrawal"));
    expect(alert(page)).toContain("Too many of these were sent from here.");
    await press(control(page, "Confirm withdrawal"));
    expect(alert(page)).toContain("This didn't reach the studio.");
    // The same words sent again are the same declaration.
    expect(send.mock.calls[0]![2]).toBe(send.mock.calls[1]![2]);
  });
  it("a member whose contract isn't listed can still say which it is", async () => {
    const { page } = await openMember("withdraw", { as: "daniel" });
    await press(control(page, "My contract isn’t here"));
    expect(field(page, "Name").value).toBe("Daniel Roth");
    expect(field(page, "Which contract").value).toBe("");
  });
  it("is one press from the withdrawal text too, with no sign-in, and the law's model form stands under that text", async () => {
    const { page } = await openMember("legal", { rest: "withdrawal" });
    expect(textOf(main(page))).toMatch(/Model withdrawal form|Muster-Widerrufsformular/);
    expect(textOf(main(page).querySelector("section"))).toContain("hallo@hafenlicht.example");
    await press(control(main(page), "Withdraw from contract"));
    expect(app.get().view).toBe("withdraw");
  });
  it("is one press away on every page, where the law gives the right", async () => {
    const { page } = await openMember("timetable");
    await press(control(page.querySelector("footer")!, "Withdraw from contract"));
    expect(app.get().view).toBe("withdraw");
    expect(has((await openMember("timetable", { profile: "us" })).page.querySelector("footer")!, "Withdraw from contract")).toBe(false);
  });
});

describe("the proof page", () => {
  const open = (more = {}) => openMember("proof", { as: "peter", rest: "REQ-0007", ...more });
  const give = async (page: HTMLElement, file: File) => {
    const input = main(page).querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await settle();
  };
  it("a file is there: who sees it, and that it can be replaced", async () => {
    const { page } = await open();
    expect(textOf(main(page))).toContain("Received: certificate.pdf, Tue 13 Oct, 10:22. The studio owner will decide and write to you.");
    await press(control(page, "Replace the file"));
    await press(control(page, "Send the document"));
    expect(alert(page)).toBe("Choose a file first.");
    await give(page, new File(["x"], "notes.txt", { type: "text/plain" }));
    await press(control(page, "Send the document"));
    expect(alert(page)).toBe("That is not a PDF or an image.");
    await give(page, new File(["x"], "letter.pdf", { type: "application/pdf" }));
    await press(control(page, "Send the document"));
    expect(textOf(main(page))).toContain("Received: letter.pdf, Thu 15 Oct, 15:40.");
  });
  it("asks for no reason and no diagnosis", async () => {
    const { page } = await open({ prepare: (w: { requests: Record<string, { file: unknown }> }) => void (w.requests["REQ-0007"]!.file = null) });
    expect(textOf(main(page))).toContain("It doesn't need to say why.");
    expect(textOf(main(page))).toContain("This link works until Wed 11 Nov, 08:14.");
  });
  it("decided, and expired after thirty days", async () => {
    expect(textOf(main((await open({ prepare: (w: { requests: Record<string, { decided: boolean }> }) => void (w.requests["REQ-0007"]!.decided = true) })).page))).toContain("This link is closed and your document is deleted.");
    expect(textOf(main((await open({ now: "2026-11-12T09:00:00Z" })).page))).toContain("This link expired on Wed 11 Nov, 08:14");
  });
  it("nobody else opens it", async () => {
    expect(textOf(main((await open({ as: "daniel" })).page))).toContain("This page isn't here");
  });
});
