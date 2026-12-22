/** Every language has every word, with the English's holes; no word sits in two parts; none says what the studio must not. */
import { describe, expect, it } from "vitest";

import { fill, translator } from "./index.tsx";
import { LANGUAGES } from "./locale.ts";
import { EN } from "./en.ts";
import { MESSAGES, PARTS } from "./messages.ts";

const holes = (s: string) => [...s.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();

describe("the words", () => {
  it("come in the eight languages", () => {
    expect(Object.keys(MESSAGES).sort()).toEqual([...LANGUAGES].sort());
  });
  for (const tag of LANGUAGES)
    it(`${tag}: every key, in the English's order, with its holes and its bold marks`, () => {
      for (const [part, en] of Object.entries(PARTS["en-US"]!)) {
        const words = PARTS[tag]![part as "customer"];
        expect(Object.keys(words), part).toEqual(Object.keys(en));
        const off = Object.entries(en).filter(([k, v]) => holes(words[k]!) !== holes(v) || words[k]!.trim() === "" || (words[k]!.match(/\*/g)?.length ?? 0) !== (v.match(/\*/g)?.length ?? 0));
        expect(off.map(([k]) => k), part).toEqual([]);
      }
    });
  it("each key sits in one part", () => {
    const seen = new Set<string>();
    for (const words of Object.values(PARTS["en-US"]!)) for (const k of Object.keys(words)) {
      expect(seen.has(k), k).toBe(false);
      seen.add(k);
    }
  });
  it("few words are left as the English", () => {
    for (const tag of LANGUAGES.slice(1)) {
      const same = Object.entries(EN).filter(([k, v]) => MESSAGES[tag]![k] === v && /[a-z]{4,}/.test(v));
      expect(same.length / Object.keys(EN).length, `${tag}: ${same.map(([k]) => k).join(", ")}`).toBeLessThan(0.04);
    }
  });
  it("never calls the flat fee a punishment, never offers cash, and has no dash for a comma in English", () => {
    const banned = /\bpenalt|strafe|\bbu(ß|ss)geld|pénalit|\bamende\b|\bbøde|\bpokut|غرامة|罚款|罰款|\bcash\b|bargeld|espèces|kontant|hotovost|نقد[اًي]|现金|現金/i;
    for (const [tag, words] of Object.entries(MESSAGES)) for (const [k, v] of Object.entries(words)) expect(banned.test(v), `${tag} ${k}: ${v}`).toBe(false);
    for (const [k, v] of Object.entries(EN)) expect(/ — /.test(v), k).toBe(false);
  });
  it("a language with no words reads English, never a key", () => {
    expect(translator("pt-PT")("nav.signIn")).toBe("Sign in");
    expect(fill("{a} {b}", { a: 1 })).toBe("1 {b}");
  });
});
