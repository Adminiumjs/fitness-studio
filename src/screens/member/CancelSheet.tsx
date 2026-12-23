/**
 * Cancelling a place: Adminium says what it costs now, and the sheet says exactly that before the press. When the free time
 * ran out while the sheet was open, nothing is cancelled: the new cost is shown and asked again.
 */
import { useState, type ReactNode } from "react";

import { SessionHead } from "../../components/parts.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Loading, Offline, State } from "../../components/States.tsx";
import { Btn, Check, Note } from "../../components/ui.tsx";
import { Late, Refused, type Booking, type CancelAnswer, type House, type MemberPort, type Session } from "../../data/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { refreshMine, say } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";

export function CancelSheet({ port, house, booking, session, onClose }: { port: MemberPort; house: House; booking: Booking; session: Session | null; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const asked = useAsync(() => port.mayCancel(booking), [port, booking.id]);
  const [newer, setNewer] = useState<CancelAnswer | null>(null);
  const [reason, setReason] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const answer = newer ?? (asked.status === "ready" ? asked.value : null);
  const go = async () => {
    if (answer === null) return;
    setBusy(true);
    setProblem(null);
    try {
      const { byStudio } = await port.cancel(booking, answer, reason);
      await refreshMine();
      say(`${t("cancel.done", { title: booking.title })}${byStudio ? ` ${t("cancel.byStudio")}` : ""}`);
      onClose();
    } catch (error) {
      if (error instanceof Late) {
        setNewer(error.answer);
        setProblem(t("cancel.nowLate"));
      } else setProblem(t(!(error instanceof Refused) ? "common.notSaved" : error.refusal.why === "paying" ? "cancel.paying" : "refuse.over"));
    } finally {
      setBusy(false);
    }
  };
  const name = answer?.used ?? "";
  const loss = (a: CancelAnswer): { tone: "t-pos" | "t-warn"; words: ReactNode } => {
    switch (a.outcome) {
      case "free":
        return { tone: "t-pos", words: <>{a.way === "pack" ? t("cancel.freePack", { name }) : a.way === "single" ? t("cancel.freeSingle") : t("cancel.free")} {a.until !== null ? rich("cancel.until", { when: f.when(a.until) }) : null}</> };
      case "late-credit":
        return { tone: "t-warn", words: rich("cancel.credit", { name: <span key="n">{name}</span> }) };
      case "late-fee":
        return { tone: "t-warn", words: rich("cancel.fee", { amount: f.money(a.fee ?? 0) }) };
      case "late-price":
        return { tone: "t-warn", words: rich("cancel.price") };
      case "late-nothing":
        return { tone: "t-warn", words: t("cancel.mark") };
    }
  };
  return (
    <Sheet
      title={t("cancel.title")}
      onClose={onClose}
      foot={
        answer === null ? null : (
          <>
            <Btn kind="danger" wide busy={busy} onClick={() => void go()}>{t("cancel.do")}</Btn>
            <Btn kind="quiet" wide onClick={onClose}>{t("cancel.keep")}</Btn>
          </>
        )
      }
    >
      {session !== null ? <SessionHead session={session} house={house} /> : <b>{booking.title}</b>}
      {answer === null ? asked.status === "error" ? asked.error instanceof Refused ? <State tone="t-n" icon="clock" title={t("cancel.over")} /> : <Offline error={asked.error} onRetry={asked.reload} /> : <Loading /> : (
        <>
          <p className="tiny">
            {answer.way === "pack" ? t("cancel.usesPack", { name }) : answer.way === "membership" ? t("mine.included", { name }) : t(answer.way === "free" ? "mine.free" : "mine.single")}
            {booking.spot !== null ? <> · {rich("mine.spot", { spot: booking.spot })}</> : null}
            {answer.outcome !== "free" && answer.until !== null ? <> · {rich("cancel.ended", { when: f.when(answer.until) })}</> : null}
          </p>
          {problem !== null ? <Note tone="t-warn" icon="circle-alert" alert>{problem}</Note> : null}
          <Note tone={loss(answer).tone} icon={loss(answer).tone === "t-pos" ? "circle-check" : "triangle-alert"}>{loss(answer).words}</Note>
          {answer.excusable && port.has("excuse") ? (
            <div className="card pad-s" style={{ background: "var(--surface-2)", boxShadow: "none" }}>
              <Check checked={reason} onChange={setReason} label={t("cancel.excuse")} sub={t("cancel.excuseSub")} />
            </div>
          ) : null}
        </>
      )}
    </Sheet>
  );
}
