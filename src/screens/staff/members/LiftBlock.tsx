/** Let somebody book again: as many of their latest marks are lifted as it takes, and the page says how many. */
import { useState } from "react";

import { num, str, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { firstName, setting, type House } from "../../../staff/facts.ts";
import { Ask, TextArea } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";

/** The marks that count now and must go, latest first, for fewer than the limit to be left. */
export function marksToLift(strikes: Row[], limit: number, days: number, now: number): Row[] {
  const counting = strikes.filter((x) => num(x["counts"]) === 1 && Date.parse(String(x["created_at"])) > now - days * 86_400_000).sort((a, b) => String(b["created_at"]).localeCompare(String(a["created_at"])));
  return counting.slice(0, Math.max(0, counting.length - limit + 1));
}

export function LiftBlock({ port, house, person, strikes, onClose }: { port: StaffPort; house: House; person: Row; strikes: Row[]; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  const [why, setWhy] = useState("");
  const name = firstName(str(person["name"]) ?? "");
  const lift = marksToLift(strikes, setting(house, "strikes_count"), setting(house, "strikes_days"), port.now());
  const go = () => p.press(async () => {
    const now = new Date(port.now()).toISOString();
    for (const x of lift) await port.update("strikes", String(x["id"]), { waived_at: now });
    // Until Adminium works the date out from the marks by itself, it is taken off here.
    if (!port.desk.open("book")) await port.update("people", String(person["id"]), { blocked_until: null });
    if (why.trim() !== "" && port.me().can("notes", "create")) await port.create("notes", { person_id: person["id"], body: why.trim() });
  });
  return (
    <Ask title={t("lift.ask", { name })} yes={t("lift.title")} no={t("lift.keep")} busy={p.busy} error={p.error} onNo={onClose} onYes={() => void go().then((ok) => { if (ok) { tell(t("lift.done", { name })); onClose(); } })}>
      <p>{rich("lift.until", { day: f.day(String(person["blocked_until"])) })} {t("lift.sub", { n: lift.length })}</p>
      <TextArea label={t("lift.why")} hint={t("notes.hint")} value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} />
    </Ask>
  );
}
