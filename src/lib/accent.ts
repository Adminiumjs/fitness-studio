/**
 * The owner's accent, held to WCAG 2.2 AA before it reaches a page: it is the buttons' ground under white words
 * and the links' colour on the page's light grounds, so it must reach 4.5:1 against white and against the lightest
 * ground a look has. An accent that does not is not used: the look's own stands, and the Look pane says why. The dark
 * theme always keeps the look's own accent (a light accent for dark grounds is the look's to choose).
 */
const HEX = /^#([0-9a-f]{6})$/i;
/** The lightest page of the three looks, the hardest one for an accent to read on. */
const LIGHTEST = "#fff8e6";

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast of two `#rrggbb` colours, 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Whether a typed colour is an accent the page may wear (AA on white and on the lightest ground). */
export function accentReads(value: string): boolean {
  return HEX.test(value) && contrast(value, "#ffffff") >= 4.5 && contrast(value, LIGHTEST) >= 4.5;
}

/** The accent a page wears, lower-case, or null for the look's own. */
export function heldAccent(value: string | null): string | null {
  const v = value?.trim() ?? "";
  return accentReads(v) ? v.toLowerCase() : null;
}
