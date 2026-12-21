/** What a save would do to the classes made from it, as Adminium answers before it is made: how many, and each that is not simply done. */
import { Chip, Mono, Note, type Tone } from "../../../components/ui.tsx";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { Fate, Preview } from "../../../staff/desk.ts";

const TONE: Record<Fate, Tone> = { made: "t-pos", moved: "t-info", changed: "t-info", removed: "t-warn", kept: "t-n", refused: "t-danger" };
const FATES = Object.keys(TONE) as Fate[];
const BECAUSE = ["held", "past", "by-hand", "made-by-hand", "instructor", "room"] as const;

export function Outcome({ preview: p }: { preview: Preview }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const told = p.rows.filter((r) => r.what === "refused" || r.what === "kept" || (r.held > 0 && r.what !== "changed"));
  const some = FATES.filter((w) => p.counts[w] > 0);
  return (
    <section className="col" style={{ gap: 10 }} aria-live="polite">
      <h3 className="h3">{t("after.title")}</h3>
      {some.length === 0 ? <p className="sub">{t("after.nothing")}</p> : <div className="row wrap" style={{ gap: 6 }}>{some.map((w) => <Chip key={w} tone={TONE[w]}>{t(`after.${w}` as MessageKey, { n: p.counts[w] })}</Chip>)}</div>}
      {told.length > 0 ? (
        <ul className="col" style={{ gap: 6 }}>
          {told.slice(0, 12).map((r, i) => {
            const why = BECAUSE.find((b) => b === r.because);
            return (
              <li key={r.id ?? `n${String(i)}`} className="tiny">
                <b><Mono>{r.from !== null && r.what !== "moved" ? f.when(r.from) : r.startsAt === null ? "" : f.when(r.startsAt)}</Mono></b>{" "}
                {r.what === "moved" && r.from !== null ? rich("after.was", { when: f.when(r.from) }) : null} {why === undefined ? null : t(`after.why.${why}`)}{r.byHand.length === 0 ? null : <> ({r.byHand.map((h) => (h === "time" || h === "room" || h === "places" ? t(`byhand.${h}`) : h)).join(", ")})</>}{r.held > 0 ? <> · {t("after.held", { n: r.held })}</> : null}
              </li>
            );
          })}
          {told.length > 12 ? <li className="tiny">{t("door.more", { n: told.length - 12 })}</li> : null}
        </ul>
      ) : null}
      {p.elsewhere > 0 ? <p className="tiny">{t("after.elsewhere", { n: p.elsewhere })}</p> : null}
      {p.rows.some((r) => r.held > 0 && (r.what === "moved" || r.what === "changed")) ? <Note icon="mail">{t("after.told")}</Note> : null}
    </section>
  );
}
