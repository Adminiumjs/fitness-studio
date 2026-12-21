/** Adminium's no at the desk, with the day, the sum or the class that goes with it; and a holding as a line. */
import { Note, Mono } from "../../../components/ui.tsx";
import { num, str } from "../../../data/rows.ts";
import type { SheetRefusal, SheetWay } from "../../../data/answers.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { refusalKey } from "../../../staff/read.ts";

export const wayKey = (w: SheetWay | undefined): string => (w === undefined ? "" : `${w.way}:${w.id ?? ""}`);

export function RefusalNote({ refusal, name, bare = false }: { refusal: SheetRefusal; name: string; bare?: boolean }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = refusal.params;
  const when = str(p["until"]) ?? str(p["at"]) ?? str(p["resets"]);
  const words = (() => {
    switch (refusal.reason) {
      case "blocked":
        return when === null ? t("refusal.blocked") : rich("refusal.blockedUntil", { day: f.day(when) });
      case "owes":
        return num(p["amount"]) === null ? t("refusal.owes") : rich("refusal.owesAmount", { amount: f.money(num(p["amount"])!) });
      case "starts":
        return when === null ? t("refusal.starts") : rich("refusal.startsOn", { day: f.day(when) });
      case "paused":
        return when === null ? t("refusal.paused") : rich("refusal.pausedUntil", { day: f.day(when) });
      case "week":
      case "month":
        return when === null || num(p["of"]) === null ? t(refusalKey(refusal.reason)) : rich("refusal.limit", { of: num(p["of"])!, day: f.day(when) });
      case "overlap":
        return str(p["startsAt"]) === null ? t("refusal.overlap") : rich("refusal.overlapWith", { title: <bdi>{str(p["title"])}</bdi>, when: f.when(String(p["startsAt"])) });
      case "age":
        return num(p["from"]) !== null && num(p["to"]) !== null ? rich("refusal.ageRange", { from: num(p["from"])!, to: num(p["to"])! }) : t("refusal.age");
      default:
        return t(refusalKey(refusal.reason));
    }
  })();
  if (bare) return <span>{words}</span>;
  return (
    <Note tone="t-danger" icon="ban" live>
      <b>{t("refusal.head", { name })}</b> {words}
    </Note>
  );
}

export function WayLine({ way: w, sub = false }: { way: SheetWay; sub?: boolean }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  if (!sub) return w.way === "single" ? <>{t("way.single")} <Mono>{f.money(num(w.price) ?? 0)}</Mono></> : <bdi>{w.name ?? t(`way.${w.way}`)}</bdi>;
  if (w.way === "pack") return <>{rich("way.left", { n: w.left ?? 0, of: w.of ?? 0 })}{w.until == null ? null : <> · {rich("way.until", { day: f.date(w.until) })}</>}</>;
  if (w.way === "membership" && w.used !== undefined) return <>{w.used.of === null ? rich(w.used.per === "week" ? "way.weekFree" : "way.monthFree", { n: w.used.count }) : rich(w.used.per === "week" ? "way.weekOf" : "way.monthOf", { n: w.used.count, of: w.used.of })}</>;
  return null;
}
