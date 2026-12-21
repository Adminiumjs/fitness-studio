/** A pay rule in a line: "€30.00 + €2.00 a head above 6", "€35.00 a class", "from 1: €30.00 · from 9: €38.00". */
import { num, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";

export const stepsOf = (rule: Row, steps: readonly Row[]): Row[] => steps.filter((s) => String(s["scale_id"]) === String(rule["scale_id"])).sort((a, b) => (num(a["from_heads"]) ?? 0) - (num(b["from_heads"]) ?? 0));

export function RuleWords({ rule, steps }: { rule: Row; steps: readonly Row[] }) {
  const { rich } = useI18n();
  const f = useFormat();
  const money = (c: string) => f.money(num(rule[c]) ?? 0);
  if (rule["basis"] === "scale") return <>{stepsOf(rule, steps).map((s, i) => <span key={String(s["id"])}>{i === 0 ? null : " · "}{rich("payrule.step", { n: num(s["from_heads"]) ?? 0, amount: f.money(num(s["amount"]) ?? 0) })}</span>)}</>;
  const bonus = num(rule["bonus_from"]);
  return (
    <>
      {(num(rule["per_head"]) ?? 0) === 0 ? rich("payrule.flat", { amount: money("base") }) : (num(rule["above"]) ?? 0) === 0 ? rich("payrule.head", { base: money("base"), head: money("per_head") }) : rich("payrule.above", { base: money("base"), head: money("per_head"), n: num(rule["above"]) ?? 0 })}
      {bonus === null || (num(rule["bonus"]) ?? 0) === 0 ? null : <> · {rich("payrule.bonus", { amount: money("bonus"), n: bonus })}</>}
    </>
  );
}
