/**
 * A room's spots, as they stand before the instructor: a taken one says so and never by whom, one out of order says when it
 * is back. Each is a button a keyboard reaches; one that can't be had says why and does nothing.
 */
import type { Spot, SpotKind } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { useFormat } from "../i18n/useFormat.tsx";
import { Icon, Mono } from "./ui.tsx";

export function SpotGrid({ spots, chosen, onPick, room }: { spots: readonly Spot[]; chosen: string | null; onPick: (id: string) => void; room: string }) {
  const { t } = useI18n();
  const f = useFormat();
  const cols = Math.max(...spots.map((s) => s.col), 1);
  const said = (s: Spot) => (s.id === chosen ? t("spot.yours") : s.state === "off" ? (s.backOn === null ? t("spot.off") : t("spot.offUntil", { day: f.day(s.backOn) })) : s.state === "taken" ? t("spot.taken") : t("spot.free"));
  return (
    <div role="group" aria-label={t("spot.choose", { room })} className="col" style={{ gap: 8 }}>
      <div className="tiny row" style={{ justifyContent: "center", gap: 4 }}>
        <Icon name="arrow-up" size={13} /> {t("spot.instructor")}
      </div>
      <div className="spots" style={{ gridTemplateColumns: `repeat(${String(cols)}, minmax(0, 1fr))` }}>
        {spots.map((s) => {
          const free = s.state === "free";
          return (
            <button
              key={s.id}
              type="button"
              className={`spot ${s.id === chosen ? "on" : s.state === "off" ? "off" : free ? "" : "taken"}`}
              style={{ gridRow: s.row, gridColumn: s.col }}
              aria-pressed={s.id === chosen}
              aria-disabled={free ? undefined : true}
              aria-label={`${s.name}: ${said(s)}`}
              onClick={() => free && onPick(s.id)}
            >
              <Mono>{s.name}</Mono>
              <span>{said(s)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
/** "Choose your reformer". */
export const spotHeading = (kind: SpotKind | null) => `spot.pick.${kind ?? "other"}` as const;
