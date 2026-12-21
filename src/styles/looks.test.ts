/** Every pair of colours that meets on a page is AA (4.5 to 1), in the three looks, light and dark. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { contrast } from "../lib/accent.ts";

const css = (file: string) => readFileSync(join(import.meta.dirname, file), "utf8");
const tokens = (source: string, selector: string): Record<string, string> => {
  const at = source.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`no ${selector}`);
  return Object.fromEntries([...source.slice(at, source.indexOf("}", at)).matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]));
};
const tempo = css("tempo.css");
const looks = css("looks.css");
const LOOKS: Record<string, Record<string, string>> = {
  "tempo light": tokens(tempo, ".fs"),
  "tempo dark": tokens(tempo, '.fs[data-theme="dark"]'),
  "soft light": tokens(looks, '.fs[data-skin="soft"]'),
  "soft dark": tokens(looks, '.fs[data-skin="soft"][data-theme="dark"]'),
  "poster light": tokens(looks, '.fs[data-skin="poster"]'),
  "poster dark": tokens(looks, '.fs[data-skin="poster"][data-theme="dark"]'),
};
/** A share of one colour over another, as `color-mix` makes a chip's ground. */
const mix = (a: string, b: string, share: number): string => `#${[1, 3, 5].map((i) => Math.round(Number.parseInt(a.slice(i, i + 2), 16) * share + Number.parseInt(b.slice(i, i + 2), 16) * (1 - share)).toString(16).padStart(2, "0")).join("")}`;

describe.each(Object.entries(LOOKS))("%s", (_name, c) => {
  it("text on every ground", () => {
    for (const ink of ["fg", "fg-muted", "fg-subtle", "accent"]) for (const ground of ["bg", "surface", "surface-2", "surface-3"]) if (!(ink === "accent" && ground === "surface-3")) expect(contrast(c[ink]!, c[ground]!), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  });
  it("words on a button and on a chip", () => {
    expect(contrast(c["accent-fg"]!, c["accent"]!)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(c["accent-2-fg"]!, c["accent-2"]!)).toBeGreaterThanOrEqual(4.5);
    for (const tone of ["pos", "warn", "danger", "info", "accent"]) {
      expect(contrast(c[tone]!, mix(c[tone]!, c["surface"]!, 0.12)), `${tone} chip`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c[tone]!, c["surface"]!), tone).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("a control's edge stands out (3 to 1)", () => {
    for (const ground of ["surface", "bg"]) expect(contrast(c["border-control"]!, c[ground]!), ground).toBeGreaterThanOrEqual(3);
  });
});
