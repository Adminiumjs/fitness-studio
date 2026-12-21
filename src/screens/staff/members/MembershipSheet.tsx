/** What staff do with a membership, each said before it is done. Adminium decides the days, asks the payment service, and writes to the member. */
import { useState } from "react";

import { Note, Radio, TextField } from "../../../components/ui.tsx";
import { instantIn } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { MemberActionInput, MemberPanel } from "../../../staff/desk.ts";
import { todayOf } from "../../../staff/facts.ts";
import { Ask, Choices, Select, TextArea } from "../../../staff/parts.tsx";
import type { Membership } from "../../../staff/people.ts";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";

export type Doing = "pause" | "resume" | "cancel" | "undo-cancel" | "change" | "record-cancel" | "cancel-now";

export function MembershipSheet({ port, membership: m, panel, doing, email, onClose }: { port: StaffPort; membership: Membership; panel: MemberPanel | null; doing: Doing; email: string | null; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  const today = todayOf(port);
  const [plan, setPlan] = useState(panel?.plans[0]?.key ?? "");
  const [received, setReceived] = useState(today);
  const [kind, setKind] = useState<"ordinary" | "serious">("ordinary");
  const [reason, setReason] = useState("");
  const [wish, setWish] = useState<"first" | "later">("first");
  const [ends, setEnds] = useState("");
  const [refund, setRefund] = useState(panel?.unused == null ? "" : panel.unused.toFixed(2));
  if (panel === null) return null;
  // The moment a letter arrived sets the end: today's is now, an earlier day's its noon.
  const input = (): MemberActionInput =>
    doing === "change" ? { action: "change", plan }
      : doing === "record-cancel" ? { action: "record-cancel", receivedAt: received === today ? new Date(port.now()).toISOString() : instantIn(received, "12:00", port.zone()), kind, reason: kind === "serious" ? reason.trim() : null, endsOn: wish === "later" ? ends : null }
        : doing === "cancel-now" ? { action: "cancel-now", refund: refund.trim() === "" || Number(refund) === 0 ? null : Number(refund).toFixed(2) }
          : { action: doing };
  const badRefund = refund.trim() !== "" && !(/^\d+([.,]\d{1,2})?$/.test(refund.trim()) && Number(refund.replace(",", ".")) <= (panel.unused ?? 0));
  const ready = doing === "change" ? plan !== "" : doing === "record-cancel" ? received !== "" && received <= today && (kind === "ordinary" || reason.trim() !== "") && (wish === "first" || ends > today) : doing === "cancel-now" ? !badRefund : true;
  const picked = panel.plans.find((x) => x.key === plan);
  const key = { pause: "pausing", resume: "resuming", cancel: "ending", "undo-cancel": "keeping", change: "changing", "record-cancel": "letter", "cancel-now": "endnow" }[doing] as "pausing" | "resuming" | "ending" | "keeping" | "changing" | "letter" | "endnow";
  return (
    <Ask title={t(`${key}.title`)} yes={t(`${key}.do`)} no={t("s.back")} danger={doing === "cancel" || doing === "cancel-now"} busy={p.busy} disabled={!ready} error={p.error} onNo={onClose} onYes={() => void p.press(() => port.desk.act(panel.id, input())).then((ok) => { if (ok) { tell(t(`${key}.done`)); onClose(); } })}>
      <p className="sub"><b><bdi>{m.plan}</bdi></b> · {f.money(m.price)}{m.minimumEnds === null ? null : <> · {rich("mship.minimum", { day: f.date(m.minimumEnds) })}</>}</p>
      <p>{t(`${key}.sub`)}</p>
      {doing === "change" ? <Select label={t("changing.to")} value={plan} options={panel.plans.map((x) => ({ value: x.key, label: `${x.name} · ${f.money(x.amount)}` }))} onChange={setPlan} /> : null}
      {doing === "change" && picked !== undefined ? <Note tone="t-n">{rich("changing.from", { amount: f.money(picked.amount) })}</Note> : null}
      {doing === "cancel" && m.minimumEnds !== null && m.minimumEnds > today ? <Note icon="calendar-x">{rich("ending.bound", { day: f.dayYear(m.minimumEnds) })}</Note> : null}
      {doing === "record-cancel" ? (
        <>
          <TextField label={t("letter.received")} type="date" className="m" max={today} hint={t("letter.receivedHint")} value={received} onChange={(e) => setReceived(e.target.value)} />
          <Choices legend={t("letter.kind")}>
            <Radio name="kind" checked={kind === "ordinary"} onChange={() => setKind("ordinary")} label={t("letter.ordinary")} />
            <Radio name="kind" checked={kind === "serious"} onChange={() => setKind("serious")} label={t("letter.serious")} sub={t("letter.seriousSub")} />
          </Choices>
          {kind === "serious" ? <TextArea label={t("letter.reason")} hint={t("letter.reasonHint")} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} /> : null}
          <Choices legend={t("letter.wish")}>
            <Radio name="wish" checked={wish === "first"} onChange={() => setWish("first")} label={t("letter.first")} sub={m.minimumEnds !== null && m.minimumEnds > today ? rich("ending.bound", { day: f.dayYear(m.minimumEnds) }) : undefined} />
            <Radio name="wish" checked={wish === "later"} onChange={() => setWish("later")} label={t("letter.later")} />
          </Choices>
          {wish === "later" ? <TextField label={t("letter.on")} type="date" className="m" min={today} value={ends} onChange={(e) => setEnds(e.target.value)} /> : null}
        </>
      ) : null}
      {doing === "cancel-now" && panel.unused !== null ? <TextField label={t("endnow.refund")} className="m" inputMode="decimal" hint={rich("endnow.refundHint", { amount: f.money(panel.unused) })} error={badRefund ? rich("endnow.refundBad", { amount: f.money(panel.unused) }) : undefined} value={refund} onChange={(e) => setRefund(e.target.value.replace(",", "."))} /> : null}
      {doing === "resume" || doing === "undo-cancel" ? null : <Note icon="mail">{email === null ? t("mship.told") : rich("mship.toldAt", { email: <bdi dir="ltr">{email}</bdi> })}</Note>}
    </Ask>
  );
}
