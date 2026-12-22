/** The studio's e-mails and texts: what queues each, who gets it, and what none of them may say. */
import { receiptProducer, withdrawEntry } from "@adminiumjs/legal-kit/manifest";
import { describe, expect, it } from "vitest";

import { buildManifest } from "./build.ts";
import { emailTemplates, type Letter } from "./emails.ts";
import { LOCALES } from "./labels.ts";
import { MAIL_KINDS, TEXT_KINDS } from "./mail-kinds.ts";
import { MAIL_WORDS } from "./mail-words/index.ts";
import { PAYMENTS } from "./memberships.ts";
import { MAIL_GAPS, MAIL_WAITS } from "./outbox-waits.ts";
import { OUTBOX_WORD, PRODUCERS } from "./outbox.ts";
import { PENDING } from "./pending.ts";
import { SURFACE_NAV, SURFACE_PARAMS } from "../surface-nav.ts";
import { textTemplates } from "./texts.ts";

const templates = emailTemplates() as unknown as { key: string; locales: Record<string, Letter> }[];
const strings = (value: unknown): string[] => (typeof value === "string" ? [value] : typeof value === "object" && value !== null ? Object.values(value).flatMap(strings) : []);
const flat = (o: unknown, at = ""): [string, string][] => (typeof o === "string" ? [[at, o]] : Object.entries(o as object).flatMap(([k, v]) => flat(v, at === "" ? k : `${at}.${k}`)));
const manifest = buildManifest() as { publicAccess: unknown[] };
interface Each { each?: { from: string; through: { table: string; from: string; to: string }[] } }
const of = (kind: string) => PRODUCERS.filter((p) => p.kind === kind) as (Each & Record<string, unknown>)[];
const reach = (kind: string) => new Set(of(kind).map((p) => (p.each === undefined ? "row" : p.each.through.map((h) => `${h.table}.${h.to}`).join(" > "))));

describe("what is sent", () => {
  it("has a producer and a template for every kind, within what Adminium allows", () => {
    const kinds = [...Object.keys(MAIL_KINDS), ...Object.keys(TEXT_KINDS)];
    expect(new Set(PRODUCERS.map((p) => p.kind))).toEqual(new Set(kinds));
    expect([...templates.map((t) => t.key), ...textTemplates().map((t) => t.key)].sort()).toEqual(Object.values(OUTBOX_WORD.kinds).sort());
    expect(PRODUCERS.length).toBeLessThanOrEqual(96);
  });
  it("names no kind that waits, and each that waits says for what", () => {
    for (const w of MAIL_WAITS) {
      expect(Object.keys(MAIL_KINDS)).not.toContain(w.kind);
      if (w.pending !== null) expect(PENDING.map((p) => p.id)).toContain(w.pending);
    }
    expect(MAIL_GAPS.length).toBeGreaterThan(0);
  });
  it("is service mail, but the one offer after a first visit, which is off until the studio wants it", () => {
    expect(Object.entries(OUTBOX_WORD.classes).filter(([, c]) => c !== "service")).toEqual([["first_visit", "marketing"]]);
    expect(of("first_visit")[0]).toMatchObject({ gate: { setting: { table: "settings", column: "follow_up_on" } } });
  });
});

describe("who gets it", () => {
  const CLASS = ["booked", "reminder", "booking_cancelled", "late_cancel", "no_show", "class_cancelled", "class_moved", "substitute", "list_joined", "list_booked", "list_offer", "list_skipped", "list_closed", "blocked"];
  it("a class: the person, and their guardians by an active link", () => {
    for (const kind of CLASS) {
      const ways = [...reach(kind)];
      expect(ways.some((w) => w.endsWith("guardian_links.guardian_id")), kind).toBe(true);
      expect(ways.some((w) => !w.includes("guardian")), kind).toBe(true);
      for (const p of of(kind)) for (const hop of p.each!.through) if (hop.table === "guardian_links") expect(hop, kind).toMatchObject({ where: [{ column: "state", in: ["active"] }] });
    }
  });
  it("never whoever only paid: no mail about a class reads who booked it or who pays", () => {
    for (const kind of CLASS) expect(JSON.stringify(of(kind)), kind).not.toMatch(/booked_by|payer|holder_email/);
  });
  it("a mail heard from a child row starts from that row's own column, never from its number", () => {
    for (const p of PRODUCERS as (Each & Record<string, { via?: string }>)[]) if (p["onChange"]?.via !== undefined || p["onCreate"]?.via !== undefined) expect(p.each?.from ?? "none").not.toBe("id");
  });
  it("a fee: after the time in which it may be dropped, and it dies when the fee does", () => {
    expect(of("fee")).toMatchObject([{ onChange: { to: "unpaid" }, dropWhen: [{ in: ["paid"] }, { in: ["waived", "refunded"] }] }]);
  });
  it("reminders only to those who want them", () => {
    for (const kind of ["reminder", "reminder_text"]) for (const p of of(kind)) expect(p["optIn"], kind).toBe(true);
  });
});

describe("what it says", () => {
  it("in every language, with the same words and the same values as in English", () => {
    const marks = (s: string) => [...s.matchAll(/\{[A-Z]+\}/g)].map((m) => m[0]).sort().filter((m, i, all) => all.indexOf(m) === i);
    const english = new Map(flat(MAIL_WORDS["en-US"]));
    for (const tag of LOCALES) {
      const words = flat(MAIL_WORDS[tag]);
      expect(words.map(([k]) => k), tag).toEqual([...english.keys()]);
      for (const [key, text] of words) expect(marks(text), `${tag} ${key}`).toEqual(marks(english.get(key)!));
    }
  });
  it("with every value filled, and none left as a mark", () => {
    for (const t of [...templates, ...textTemplates()]) for (const tag of LOCALES) for (const s of strings(t.locales[tag])) expect(s, `${t.key} ${tag}`).not.toMatch(/(?<!\{)\{[A-Z]+\}/);
  });
  it("never a reason, a health matter, a penalty or a dash for a pause", () => {
    const BAD = /\b(ill|illness|sick|injur\w*|pregnan\w*|health|penalt\w*|punish\w*|krank\w*|verletz\w*|schwanger\w*|gesundheit\w*|strafe\w*|malad\w*|santé|syg\w*|nemoc\w*)\b|—/i;
    for (const t of templates) for (const tag of ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ"]) for (const s of strings(t.locales[tag])) expect(s, `${t.key} ${tag}`).not.toMatch(BAD);
  });
  it("every button opens a page there is", () => {
    const paths = new Set([...SURFACE_NAV, ...SURFACE_PARAMS].map((e) => `${e.side}:${e.path}`));
    for (const t of templates) for (const b of t.locales["en-US"]!.blocks.filter((x) => x.block === "email.button")) {
      const url = String(b.data["url"]);
      if (url === "{{pay_url}}") continue;
      const at = url.startsWith("{{staff_url}}") ? `staff:${url.slice(13)}` : url === "{{manage_url}}" ? "customer:account" : `customer:${url.replace("{{booking_url}}", "").replace(/\/(l-)?\{\{(order|request|session)\.id\}\}$/, "")}`;
      expect(paths, `${t.key}: ${url}`).toContain(at);
    }
  });
  it("no text carries a link, a code or money", () => {
    for (const t of textTemplates()) for (const tag of LOCALES) expect(t.locales[tag].body, t.key).not.toMatch(/https?:|_url|code|money/);
  });
  it("says du in German wherever the studio speaks for itself; the law's own texts keep their Sie", () => {
    const LAW = new Set(["withdraw", "form-title", "form", "terms-title", "terms"]);
    for (const t of templates) {
      const { subject, preheader, blocks, footer } = t.locales["de-DE"]!;
      for (const s of strings([subject, preheader, footer, blocks.filter((b) => !LAW.has(b.id)).map((b) => b.data)])) expect(s, t.key).not.toMatch(/\b(Ihr|Ihre|Ihren|Ihrem|Ihrer|Ihnen)\b/);
    }
  });
  it("a purchase and a membership carry the terms, and one made online the right to withdraw with its form", () => {
    for (const kind of ["fitness-receipt", "fitness-member-welcome"]) {
      const letter = templates.find((t) => t.key === kind)!.locales["de-DE"]!;
      expect(letter.blocks.map((b) => b.id)).toEqual(expect.arrayContaining(["terms", "withdraw", "form", "early"]));
      expect(letter.blocks.find((b) => b.id === "form")!.showWhen!.var).toMatch(/mail_distance$/);
    }
  });
});

describe("the receipt of a purchase", () => {
  it("says what was bought, the total, the VAT in it, and how and when it was paid, in every language", () => {
    for (const tag of LOCALES) {
      const said = JSON.stringify(templates.find((t) => t.key === "fitness-receipt")!.locales[tag]!.blocks);
      expect(said, tag).toMatch(/\{\{row\.name\|[^{}|]+\}\}/);
      for (const fact of ["order.total.money", "order.vat.money", "order.vat_rate.percent", "row.method.label", "row.paid_at.date", "order.ref"]) expect(said, `${tag} ${fact}`).toContain(`{{${fact}}}`);
    }
  });
  it("is the only one: Adminium sends its own for everything else that is paid, never for an order", () => {
    expect(PAYMENTS.payables.map((p) => [p.table, p.receipt]).filter(([, by]) => by !== "engine")).toEqual([["orders", "app"]]);
  });
});

describe("at night", () => {
  it("whoever the list books or passes over reads it in the morning, and no text goes round that", () => {
    const night = { from: { table: "settings", column: "quiet_from" }, to: { table: "settings", column: "quiet_to" } };
    for (const kind of ["list_booked", "list_skipped", "list_booked_text"]) for (const p of of(kind)) expect(p, kind).toMatchObject({ quiet: night });
    expect(OUTBOX_WORD.waiting).not.toContain("list_booked_text");
  });
});

describe("the receipt of a withdrawal sent with no sign-in", () => {
  it("is the legal kit's own entry and producer, over this app's table", () => {
    expect(manifest.publicAccess).toContainEqual(withdrawEntry({ table: "withdrawal_notices" }));
    expect(of("withdrawal_notice")).toEqual([{ ...receiptProducer({ kind: "withdrawal_notice", table: "withdrawal_notices" }), link: "notice_id" }]);
  });
  it("says what was typed and when it came, in every language, with no link in it", () => {
    const { locales } = templates.find((t) => t.key === "fitness-withdrawal-notice")!;
    expect(Object.keys(locales).sort()).toEqual([...LOCALES].sort());
    for (const [tag, letter] of Object.entries(locales)) {
      const all = JSON.stringify(letter);
      for (const hole of ["{{withdrawal.number}}", "{{withdrawal.order_ref}}", "{{withdrawal.received_at}}", "{{appName}}"]) expect(all, `${tag} ${hole}`).toContain(hole);
      expect(all, tag).not.toMatch(/https?:|_url/);
    }
    expect(JSON.stringify(locales["en-US"])).not.toMatch(/cancel/i);
  });
});
