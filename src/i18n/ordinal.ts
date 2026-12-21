/** "1st", "2.", "1er": a place in a line, as each language writes one. */
export function ordinal(locale: string, n: number): string {
  const base = locale.split("-")[0]!.toLowerCase();
  if (base === "en") {
    const rule = new Intl.PluralRules("en", { type: "ordinal" }).select(n);
    return `${String(n)}${{ one: "st", two: "nd", few: "rd", other: "th", zero: "th", many: "th" }[rule]}`;
  }
  if (base === "fr") return n === 1 ? "1er" : `${String(n)}e`;
  if (base === "zh") return `第${String(n)}`;
  if (base === "ar") return ["الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن", "التاسع", "العاشر"][n - 1] ?? String(n);
  return `${String(n)}.`;
}
