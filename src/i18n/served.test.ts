// @vitest-environment happy-dom
/** The words somebody changed on the server: over the app's own in every language, each side its parts, and nothing asked or lost without them. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MESSAGES } from "./messages.ts";

const REPO = join(import.meta.dirname, "..", "..");
const WORDS = { translations: { v: 4, base: "/apps/fitness/_words" } };
let asked: string[] = [];
const server = (answer: (path: string) => unknown) => vi.stubGlobal("fetch", async (url: string) => {
  asked.push(url);
  const words = answer(url);
  return words === undefined ? new Response("<!doctype html>", { status: 404 }) : words instanceof Error ? Promise.reject(words) : Response.json(words);
});
/** The words as a page that has just been opened reads them. */
async function page() {
  vi.resetModules();
  const [{ setServedWords }, { loadWords }, { translator }] = await Promise.all([import("./served.ts"), import("./load.ts"), import("./index.tsx")]);
  return { setServedWords, loadWords, translator };
}
beforeEach(() => { asked = []; });
afterEach(() => vi.unstubAllGlobals());

describe("the words changed on the server", () => {
  it("lie over the app's own, in German and in English, for the side that asks", async () => {
    server((path) => ({ "/apps/fitness/_words/customer/de-DE.json?v=4": { "nav.classes": "x", "class.book": 7 }, "/apps/fitness/_words/shared/de-DE.json?v=4": { "rules.read": "Ich halte mich daran." }, "/apps/fitness/_words/shared/en-US.json?v=4": { "rules.read": "I will." } })[path]);
    const { setServedWords, loadWords, translator } = await page();
    setServedWords(WORDS, "customer");
    await loadWords("de-DE");
    expect(translator("de-DE")("rules.read")).toBe("Ich halte mich daran.");
    expect(translator("de-DE")("rules.care")).toBe(MESSAGES["de-DE"]!["rules.care"]);
    await loadWords("de-DE");
    await loadWords("en-US");
    expect(translator("en-US")("rules.read")).toBe("I will.");
    expect(translator("en-US")("rules.care")).toBe(MESSAGES["en-US"]!["rules.care"]);
    expect(asked).toEqual(["customer/de-DE", "shared/de-DE", "customer/en-US", "shared/en-US"].map((x) => `/apps/fitness/_words/${x}.json?v=4`));
  });
  it("are the staff side's own parts there", async () => {
    server(() => undefined);
    const { setServedWords, loadWords } = await page();
    setServedWords(WORDS, "staff");
    await loadWords("de-DE");
    expect(asked).toEqual(["staff/de-DE", "shared/de-DE"].map((x) => `/apps/fitness/_words/${x}.json?v=4`));
  });
  it("are not asked for where none was changed", async () => {
    server(() => ({}));
    const { setServedWords, loadWords, translator } = await page();
    for (const doc of [null, {}, { translations: null }, { translations: { v: 1 } }]) setServedWords(doc, "customer");
    await loadWords("de-DE");
    await loadWords("en-US");
    expect(asked).toEqual([]);
    expect(translator("de-DE")("rules.read")).toBe(MESSAGES["de-DE"]!["rules.read"]);
  });
  it("leave the app's own when the server fails, answers with a page or answers too late", async () => {
    for (const answer of [() => new Error("away"), () => undefined, () => [1], () => null]) {
      server(answer);
      const { setServedWords, loadWords, translator } = await page();
      setServedWords(WORDS, "customer");
      await loadWords("fr-FR");
      expect(translator("fr-FR")("rules.read")).toBe(MESSAGES["fr-FR"]!["rules.read"]);
    }
    vi.stubGlobal("fetch", (_url: string, init: RequestInit) => new Promise((_ok, no) => init.signal!.addEventListener("abort", () => no(new Error("too late")))));
    const { setServedWords, loadWords, translator } = await page();
    setServedWords(WORDS, "customer");
    await loadWords("fr-FR");
    expect(translator("fr-FR")("rules.read")).toBe(MESSAGES["fr-FR"]!["rules.read"]);
  });
});

describe("the folder Adminium reads", () => {
  it("is in order: each word in the part of the side that says it", () => {
    expect(execFileSync(process.execPath, [join(REPO, "node_modules", "@adminiumjs", "app-kit", "bin", "adminium-app.mjs"), "words", "--check"], { cwd: REPO, encoding: "utf8" })).toContain("in order");
  });
  it("lets nobody change the words the law gives, or those a record repeats", () => {
    const { locked, parts } = JSON.parse(readFileSync(join(REPO, "translations", "index.json"), "utf8")) as { locked: string[]; parts: string[] };
    expect(parts).toEqual(["staff", "customer", "shared", "manifest"]);
    for (const key of locked) expect(MESSAGES["en-US"], key).toHaveProperty([key]);
    expect(locked).toEqual(expect.arrayContaining(["join.do", "leave.do", "back.do", "early.ask", "early.askPack", "account.texts"]));
  });
});
