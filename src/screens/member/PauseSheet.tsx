/** Pausing a membership: how often, how long, from when, what it costs, and whether the minimum term moves with it. */
import { useState } from "react";

import { SoldBy } from "../../components/parts.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, Nothing, Offline } from "../../components/States.tsx";
import { Btn, Note, Radio } from "../../components/ui.tsx";
import { Refused, type MemberPort, type MembershipView, type Studio } from "../../data/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { refreshMine, say } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";

export function PauseSheet({ port, studio, membership: m, onClose, onDone }: { port: MemberPort; studio: Studio; membership: MembershipView; onClose: () => void; onDone: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const read = useAsync(() => port.mayPause(m.id), [port, m.id]);
  const plans = useAsync(() => port.prices(), [port]);
  const [length, setLength] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const a = read.status === "ready" ? read.value : null;
  const plan = plans.status === "ready" ? plans.value.plans.find((p) => p.id === m.planId) : undefined;
  const unit = plan?.period ?? "month";
  const chosen = a?.lengths.find((l) => l.periods === length) ?? a?.lengths[0];
  const ask = async () => {
    if (chosen === undefined) return;
    setBusy(true);
    setProblem(null);
    try {
      const { url } = await port.pause(m.id, chosen.periods);
      if (url !== null) {
        window.location.assign(url);
        return;
      }
      await refreshMine();
      onDone();
      say(t("pause.done", { day: f.day(a!.startsOn) }));
      onClose();
    } catch (error) {
      setProblem(t(error instanceof Refused ? "pause.refused" : "common.notSaved"));
      read.reload();
    } finally {
      setBusy(false);
    }
  };
  const title = t("pause.title", { plan: m.plan });
  if (a === null) return <Sheet title={title} onClose={onClose}>{read.status === "error" ? <Offline error={read.error} onRetry={read.reload} /> : <Loading />}</Sheet>;
  if (a.left === 0) return <Sheet title={title} onClose={onClose}><Nothing icon="circle-pause" title={t("pause.usedUp")}>{t("pause.usedUpSub", { n: a.perYear })}</Nothing></Sheet>;
  return (
    <Sheet
      title={title}
      onClose={onClose}
      foot={
        <>
          <Btn kind="primary" wide busy={busy} onClick={() => void ask()}>{a.fee === null ? t("pause.do") : t("pause.doPay", { fee: f.money(a.fee) })}</Btn>
          <SoldBy studio={studio} />
        </>
      }
    >
      <div>
        <p className="line"><span className="grow">{t("pause.perYear")}</span><span>{rich("pause.left", { n: a.perYear, left: a.left })}</span></p>
        <p className="line"><span className="grow">{t("pause.starts")}</span><span>{rich("pause.atRenewal", { day: f.day(a.startsOn) })}</span></p>
      </div>
      <fieldset className="col" style={{ gap: 8 }}>
        <legend className="eyebrow" style={{ marginBottom: 6 }}>{t("pause.length")}</legend>
        {a.lengths.map((l) => <Radio key={l.periods} name="length" checked={l.periods === chosen?.periods} onChange={() => setLength(l.periods)} label={f.count(l.periods * (plan?.every ?? 1), unit)} sub={rich("pause.until", { day: f.dayYear(l.until) })} />)}
      </fieldset>
      {a.fee !== null ? (
        <div className="card pad-s row" style={{ boxShadow: "none" }}>
          <span className="grow"><b>{t("pause.fee")}</b><span className="tiny" style={{ display: "block" }}>{t("pause.feeSub")}</span></span>
          <b className="m">{f.money(a.fee)}</b>
        </div>
      ) : null}
      {chosen?.minimumEnds != null ? <Note icon="calendar-days" live>{rich(a.movesTerm ? "pause.termMoves" : "pause.termStays", { day: f.dayYear(chosen.minimumEnds) })}</Note> : null}
      <p className="tiny">{t("pause.notice", { days: f.count(a.noticeDays, "day") })}</p>
      {problem !== null ? <Note tone="t-warn" icon="circle-alert" alert>{problem}</Note> : null}
    </Sheet>
  );
}
