/** A child added at the desk for the person who books and pays for them, with how the studio checked that they may. */
import { useState } from "react";

import { Note, TextField } from "../../../components/ui.tsx";
import { str, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { firstName, todayOf } from "../../../staff/facts.ts";
import { Ask } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";

export function AddChild({ port, guardian, onClose }: { port: StaffPort; guardian: Row; onClose: () => void }) {
  const { t } = useI18n();
  const p = usePress();
  const [name, setName] = useState("");
  const [born, setBorn] = useState("");
  const [check, setCheck] = useState("");
  const today = todayOf(port);
  const adult = born !== "" && `${String(Number(born.slice(0, 4)) + 18)}${born.slice(4)}` <= today;
  const may = port.me().can("guardian_links", "update");
  const save = () => p.press(async () => {
    const child = await port.create("people", { name: name.trim(), born_on: born, minor: true, made_by: "desk", home_location_id: guardian["home_location_id"] });
    const now = new Date(port.now()).toISOString();
    const link = await port.create("guardian_links", { guardian_id: guardian["id"], child_id: child["id"], started_by: "desk", desk_confirmed_at: now, desk_confirmed_by: port.me().name, desk_check: check.trim() });
    if (may) await port.update("guardian_links", String(link["id"]), { state: "active" });
  });
  return (
    <Ask title={t("kin.add")} yes={t("kin.addDo")} no={t("s.cancel")} busy={p.busy} disabled={name.trim() === "" || born === "" || adult || check.trim() === ""} error={p.error} onNo={onClose} onYes={() => void save().then((ok) => { if (ok) { tell(t(may ? "kin.added" : "kin.addedWaits")); onClose(); } })}>
      <p className="sub">{t("kin.addSub", { name: firstName(str(guardian["name"]) ?? "") })}</p>
      <TextField label={t("s.name")} value={name} maxLength={120} autoComplete="off" onChange={(e) => setName(e.target.value)} />
      <TextField label={t("people.born")} type="date" className="m" max={today} error={adult ? t("kin.adult") : undefined} value={born} onChange={(e) => setBorn(e.target.value)} />
      <TextField label={t("kin.how")} hint={t("kin.howHint")} value={check} maxLength={200} onChange={(e) => setCheck(e.target.value)} />
      {may ? null : <Note tone="t-n" icon="clock">{t("kin.managerConfirms")}</Note>}
    </Ask>
  );
}
