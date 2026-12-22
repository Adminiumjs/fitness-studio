/** What the class screens share: a class's state in a word, and what a booking was paid with. */
import { Chip } from "../../../components/ui.tsx";
import { str, yes, type Row } from "../../../data/rows.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { isPast, plansByMembership, type Klass } from "../../../staff/facts.ts";
import type { StaffPort } from "../../../staff/port.ts";

export function StateChip({ klass: c, port }: { klass: Klass; port: StaffPort }) {
  const { t } = useI18n();
  if (c.state === "cancelled") return <Chip tone="t-danger">{t("class.cancelled")}</Chip>;
  if (c.state === "taught" || c.state === "settled") return <Chip tone="t-pos">{t(c.state === "taught" ? "class.taught" : "class.settled")}</Chip>;
  if (isPast(port, c.endsAt)) return <Chip>{t("class.ended")}</Chip>;
  if (isPast(port, c.startsAt)) return <Chip tone="t-acc">{t("class.running")}</Chip>;
  if (c.booked >= c.places) return <Chip tone="t-warn">{t("class.full")}</Chip>;
  return <Chip tone="t-info">{t("class.coming")}</Chip>;
}

const WAYS = ["membership", "pack", "single", "free"] as const;
/** "Unlimited 12", "Pack", "Single price": the plan by its name, the pack's own name only where Offers says it. */
export function useUsed(plans: Map<string, string>): (b: Row) => string {
  const { t } = useI18n();
  const f = useFormat();
  return (b) => {
    const plan = plans.get(String(b["membership_id"]));
    if (plan !== undefined && plan !== "") return plan;
    const way = WAYS.find((w) => w === b["way"]) ?? "free";
    const word = t(`way.${way}` as MessageKey);
    const price = b["list_price"];
    return way === "single" && typeof price === "number" && price > 0 ? `${word} ${f.money(price)}` : word;
  };
}
export const plansOf = (port: StaffPort, bookings: Row[]) => plansByMembership(port, [...new Set(bookings.map((b) => str(b["membership_id"])).filter((x): x is string => x !== null))]);

const TONE = { held: "t-warn", booked: "t-info", attended: "t-pos", no_show: "t-danger", cancelled: "t-n", late_cancelled: "t-warn", class_cancelled: "t-n", lapsed: "t-n" } as const;
export function BookingChip({ booking: b }: { booking: Row }) {
  const { t } = useI18n();
  const state = (String(b["state"]) in TONE ? String(b["state"]) : "booked") as keyof typeof TONE;
  if (yes(b["excused"]) && (state === "late_cancelled" || state === "no_show")) return <Chip>{t("booking.excused")}</Chip>;
  return <Chip tone={TONE[state]}>{t(`booking.${state}`)}</Chip>;
}
