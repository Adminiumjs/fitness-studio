/** The points to check: whole in every language, about places there are, in the shape Adminium takes, and nothing of the studio in the issue. */
import { LANGUAGES } from "../i18n/locale.ts";
import { PARTS } from "../i18n/messages.ts";
import { buildManifest } from "../manifest/build.ts";
import { describe, expect, it } from "vitest";

import FILE from "./points.json" with { type: "json" };
import { countryOf, issueFor, POINTS, pointsFor } from "./points.ts";

const TEXTS = ["title", "does", "why", "choice"] as const;
const BANNED = /\bpenalt|strafe|\bbu(ß|ss)geld|pénalit|\bamende\b|\bbøde|\bpokut|غرامة|罚款|罰款|\bcash\b|bargeld|espèces|kontant|hotovost|نقد[اًي]|现金|現金|—/i;

describe("the points to check", () => {
  it("are each named once and written in the eight languages, within the length Adminium takes", () => {
    expect(new Set(POINTS.map((p) => p.key)).size).toBe(POINTS.length);
    expect(FILE.repository).toBe("https://github.com/Adminiumjs/fitness-studio");
    for (const p of POINTS) {
      expect(p.key).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(p.rev).toBeGreaterThanOrEqual(1);
      expect(["lawyer", "tax"]).toContain(p.ask);
      expect(Object.keys(p).filter((k) => !["key", "rev", "ask", "countries", "where", ...TEXTS].includes(k)), p.key).toEqual([]);
      for (const field of TEXTS) {
        expect(Object.keys(p[field]).sort(), `${p.key} ${field}`).toEqual([...LANGUAGES].sort());
        for (const tag of LANGUAGES) {
          const text = p[field][tag];
          expect(text.length, `${p.key} ${field} ${tag}`).toBeLessThanOrEqual(field === "title" ? 120 : 1000);
          expect(text, `${p.key} ${field} ${tag}`).not.toMatch(BANNED);
          if (tag !== "en-US") expect(text, `${p.key} ${field} ${tag}`).not.toBe(p[field]["en-US"]);
        }
      }
    }
  });
  it("are about a text, an e-mail or a setting there is", () => {
    const m = buildManifest() as unknown as { requiredTables: { ref: string; columns: { ref: string }[] }[]; emailTemplates: { key: string }[]; legal: { kinds: string[] } };
    for (const p of POINTS) for (const where of p.where ?? []) {
      const [kind, ...rest] = where.split(":");
      const name = rest.join(":");
      if (kind === "legal") expect(m.legal.kinds, where).toContain(name);
      else if (kind === "email") expect(m.emailTemplates.map((t) => t.key), where).toContain(name);
      else if (kind === "setting") {
        const [table, column] = name.split(".");
        expect(m.requiredTables.find((t) => t.ref === table)?.columns.map((c) => c.ref), where).toContain(column);
      } else {
        const [part, key] = [rest[0]!, rest.slice(1).join(":")];
        expect(kind, where).toBe("words");
        expect(PARTS["en-US"]![part === "customer" ? "member" : (part as "staff" | "shared")], where).toHaveProperty([key]);
      }
    }
  });
  it("begin with the studio's own country, and leave out another's", () => {
    const keys = (c: string | null) => pointsFor(c).here.map((p) => p.key);
    expect(keys("DE")).toEqual(expect.arrayContaining(["early-start", "terms", "pause-end", "legal-notice", "accessibility"]));
    expect(keys("GB")).toEqual(["early-start", "single-class", "uk-memberships"]);
    expect(keys("US")).toEqual(["us-states"]);
    expect(keys("AT")).toEqual(["early-start", "single-class", "accessibility"]);
    expect(keys("JP")).toEqual([]);
    expect(pointsFor(null).everywhere.map((p) => p.key)).toEqual(pointsFor("DE").everywhere.map((p) => p.key));
  });
  it("take the country as it is written, else the one the pages' law belongs to", () => {
    expect([countryOf("at", "de"), countryOf("UK", "other"), countryOf("", "uk"), countryOf("Germany", "de"), countryOf("", "other")]).toEqual(["AT", "GB", "GB", "DE", null]);
  });
  it("make a public issue with the app, the version, the point and the language in it, and nothing else", () => {
    const url = new URL(issueFor(POINTS[0]!, "de-DE", { mine: "Mein Vorschlag:", note: "Öffentlich." }));
    expect(url.origin + url.pathname).toBe("https://github.com/Adminiumjs/fitness-studio/issues/new");
    expect([...url.searchParams.keys()]).toEqual(["title", "body"]);
    expect(url.searchParams.get("body")!.split("\n")).toEqual(["App: Fitness Studio", expect.stringMatching(/^Version: \d+\.\d+\.\d+$/), "Point: house-rules (1)", "Language: de-DE", "", `> ${POINTS[0]!.choice["de-DE"]}`, "", "Mein Vorschlag:", "", "", "Öffentlich."]);
    // GitHub refuses an address much longer than this.
    for (const p of POINTS) for (const tag of LANGUAGES) expect(issueFor(p, tag, { mine: "x".repeat(40), note: "x".repeat(80) }).length, `${p.key} ${tag}`).toBeLessThan(8000);
  });
});
