/** A pack prepared at the desk: the member opens it by its link, sees every fact and box themself, and pays on their own phone. */
import { useState } from "react";

import { Note, Radio, TextField } from "../../../components/ui.tsx";
import { num, str, yes } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { DeskRefused } from "../../../staff/desk.ts";
import { firstName } from "../../../staff/facts.ts";
import { Ask, Choices, Pending, Waits } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead } from "../../../staff/read.ts";
import { tell, useStaff } from "../../../staff/state.ts";
import { Sheet } from "../../../components/Sheet.tsx";

export function PurchaseLink({ port, person, onClose }: { port: StaffPort; person: { id: string; name: string; email: string | null }; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  const place = useStaff((s) => s.place);
  const [why, setWhy] = useState("");
  /** An intro offer for somebody who is not new: staff may, and say why. */
  const known = p.error instanceof DeskRefused && p.error.refusal.reason === "newcomers-only";
  const [pack, setPack] = useState<string | null>(null);
  const read = useRead(async () => (await port.rows("pack_products")).filter((x) => yes(x["active"])).sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0)), [port]);
  if (!port.desk.open("sell")) return <Sheet title={t("buylink.title")} onClose={onClose}><Waits door="sell" /></Sheet>;
  return (
    <Ask title={t("buylink.title")} yes={t("buylink.send", { name: firstName(person.name) })} no={t("s.cancel")} busy={p.busy} disabled={pack === null || person.email === null || (known && why.trim() === "")} error={known ? null : p.error} onNo={onClose} onYes={() => void p.press(async () => { await port.desk.prepare({ person: person.id, pack: pack!, place, ...(why.trim() === "" ? {} : { why: why.trim() }) }); }).then((ok) => { if (ok) { tell(t("buylink.sent", { name: firstName(person.name) })); onClose(); } })}>
      <p className="sub">{t("buylink.sub")}</p>
      <Pending read={read} />
      {read.status === "ready" ? <Choices legend={t("buylink.what")}>{read.value.map((x) => <Radio key={String(x["id"])} name="pack" checked={pack === String(x["id"])} onChange={() => setPack(String(x["id"]))} label={<bdi>{str(x["name"])}</bdi>} sub={<>{rich("buylink.facts", { amount: f.money(num(x["price"]) ?? 0), n: num(x["classes"]) ?? 0 })}{yes(x["intro"]) ? <> · {t("buylink.intro")}</> : null}</>} />)}</Choices> : null}
      {known ? <TextField label={t("buylink.why")} hint={t("buylink.known", { name: firstName(person.name) })} value={why} maxLength={120} onChange={(e) => setWhy(e.target.value)} /> : null}
      {person.email === null ? <Note tone="t-warn" icon="circle-alert">{t("buylink.noEmail")}</Note> : <Note icon="mail">{rich("buylink.to", { email: <bdi dir="ltr">{person.email}</bdi> })}</Note>}
    </Ask>
  );
}
