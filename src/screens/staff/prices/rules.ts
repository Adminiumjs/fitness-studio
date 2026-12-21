/** What a country's law refuses in a plan, before anybody can join it. Adminium and the lawyer have the last word; this stops the plain mistakes. */
export interface PlanShape {
  profile: string;
  period: string;
  every: number;
  minimum: number | null;
  ends: number | null;
}
/** The months one paid period lasts; 0 for days and weeks. */
export const monthsIn = (p: Pick<PlanShape, "period" | "every">): number => (p.period === "year" ? 12 : p.period === "month" ? 1 : 0) * p.every;
export type PlanProblem = "long" | "yearly";
/** Germany: no first minimum term over 24 months, and nothing that renews by itself for another year (or longer). */
export function planProblem(p: PlanShape): PlanProblem | null {
  if (p.profile !== "de") return null;
  if (p.minimum !== null && p.minimum * monthsIn(p) > 24) return "long";
  if (monthsIn(p) >= 12 && p.ends === null) return "yearly";
  return null;
}
