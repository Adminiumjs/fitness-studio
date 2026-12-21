/** Mark a class taught, or put the count right while corrections run: how many people were there, when the door missed somebody. */
import { useState } from "react";

import { TextField } from "../../../components/ui.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import type { Klass } from "../../../staff/facts.ts";
import { Ask } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";

export function HeadCount({ port, klass, onClose }: { port: StaffPort; klass: Klass; onClose: () => void }) {
  const { t, rich } = useI18n();
  const p = usePress();
  const [n, setN] = useState(String(klass.heads));
  const count = Number(n);
  const good = n.trim() !== "" && Number.isInteger(count) && count >= 0 && count <= 500;
  const mark = klass.state === "planned";
  const save = async () => {
    const counted = count === klass.came ? null : count;
    await port.update("sessions", klass.id, { ...(mark ? { state: "taught" } : {}), ...(counted === klass.counted ? {} : { heads_counted: counted }) });
  };
  return (
    <Ask title={t(mark ? "taught.title" : "count.correct")} yes={t(mark ? "taught.do" : "s.save")} no={t("s.cancel")} busy={p.busy} disabled={!good} error={p.error} onNo={onClose} onYes={() => void p.press(save).then((ok) => { if (ok) { tell(t(mark ? "taught.done" : "count.done")); onClose(); } })}>
      <p className="sub">{rich("count.checkedIn", { n: klass.came })}</p>
      <TextField label={t("count.people")} hint={t("count.hint")} error={good ? undefined : t("count.bad")} className="m" type="number" min={0} max={500} inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} />
    </Ask>
  );
}
