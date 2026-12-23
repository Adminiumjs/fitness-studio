/** The points to check: whole in every language, about places there are, in the shape Adminium takes. */
import { LANGUAGES } from "../i18n/locale.ts";
import { PARTS } from "../i18n/messages.ts";
import { buildManifest } from "../manifest/build.ts";
import { describe, expect, it } from "vitest";

import FILE from "./points.json" with { type: "json" };
import { POINTS } from "./points.ts";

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
    const m = buildManifest() as unknown as { requiredSchema: { tables: { ref: string; columns: { ref: string }[] }[] }; emailTemplates: { key: string }[]; legal: { kinds: string[] } };
    for (const p of POINTS) for (const where of p.where ?? []) {
      const [kind, ...rest] = where.split(":");
      const name = rest.join(":");
      if (kind === "legal") expect(m.legal.kinds, where).toContain(name);
      else if (kind === "email") expect(m.emailTemplates.map((t) => t.key), where).toContain(name);
      else if (kind === "setting") {
        const [table, column] = name.split(".");
        expect(m.requiredSchema.tables.find((t) => t.ref === table)?.columns.map((c) => c.ref), where).toContain(column);
      } else {
        const [part, key] = [rest[0]!, rest.slice(1).join(":")];
        expect(kind, where).toBe("words");
        expect(PARTS["en-US"]![part as "customer"], where).toHaveProperty([key]);
      }
    }
  });
  it("are in the manifest, where Adminium reads them", () => {
    expect(buildManifest()["points"]).toEqual(FILE);
    for (const p of POINTS) for (const c of p.countries ?? []) expect(c, p.key).toMatch(/^[A-Z]{2}$/);
  });
});
