/** How a plan and a pack are put into words: the same lines on the prices, the join page and the membership. */
import type { House, PackProduct, Plan } from "../data/port.ts";
import type { I18n } from "../i18n/index.tsx";
import type { Format } from "../i18n/format.ts";

const DAYS_A_MONTH = 365.25 / 12;
/** A pack's life in months where it is a whole number of them, else in days. */
export function lifeOf(days: number, f: Format): string {
  const months = Math.round(days / DAYS_A_MONTH);
  return months > 0 && Math.abs(days - months * DAYS_A_MONTH) < 2 ? f.count(months, "month") : f.count(days, "day");
}
/** "a month", or "every 2 months". */
export const rhythm = (p: Pick<Plan, "period" | "every">, t: I18n["t"], f: Format): string => (p.every === 1 ? t(`per.${p.period}`) : t("per.every", { count: f.count(p.every, p.period) }));

/** "Valid at all locations", "Winterhude only". */
export function whereOf(locations: string[] | null, house: House, t: I18n["t"], locale: string): string {
  if (locations === null) return t("price.everywhere");
  const names = locations.map((id) => house.locations.find((l) => l.id === id)?.name).filter((n): n is string => n !== undefined);
  return t("price.onlyAt", { names: new Intl.ListFormat(locale, { type: "conjunction" }).format(names) });
}
/** What a plan covers: every class, so many a month, or the kinds it names. */
export function coverOf(p: Plan, house: House, t: I18n["t"], locale: string): string {
  const kinds = p.covers === null ? null : new Intl.ListFormat(locale, { type: "conjunction" }).format(p.covers.map((id) => house.types.find((x) => x.id === id)?.name).filter((n): n is string => n !== undefined));
  const much = p.perMonth !== null ? t("price.perMonth", { n: p.perMonth }) : p.perWeek !== null ? t("price.perWeek", { n: p.perWeek }) : kinds === null ? t("price.unlimited") : null;
  return [kinds !== null && kinds !== "" ? t("price.onlyKinds", { kinds }) : null, much].filter((x) => x !== null).join(" · ");
}
export const packCover = (p: PackProduct, t: I18n["t"]): string => (p.covers === null ? t("price.everyClass") : t("price.kindClasses", { kind: p.covers }));
