/** The tablets by the doors: which are in use and when each was last seen. A tablet switched off lets nobody in, at once. */
import { useState } from "react";

import { Btn, Note, TextField } from "../../../components/ui.tsx";
import { str, yes, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { nameIn, type House } from "../../../staff/facts.ts";
import { Ask, Panel, Problem, Select, Switch } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell, useStaff } from "../../../staff/state.ts";

export function Tablets({ port, house, devices, on, onSwitch }: { port: StaffPort; house: House; devices: Row[]; on: boolean; onSwitch: (on: boolean) => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const places = useStaff((s) => s.places);
  const p = usePress();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", place: places[0]?.id ?? "" });
  const add = () => p.press(async () => { await port.create("devices", { name: form.name.trim(), location_id: form.place }); }).then((ok) => { if (ok) { setAdding(false); setForm({ name: "", place: places[0]?.id ?? "" }); tell(t("s.saved")); } });
  return (
    <Panel title={t("tablets.title")} id="set-tablets" right={places.length === 0 ? undefined : <Btn small icon="plus" onClick={() => setAdding(true)}>{t("tablets.add")}</Btn>}>
      <Switch on={on} onChange={onSwitch} label={t("tablets.on")} sub={t("tablets.onSub")} />
      {devices.map((d) => {
        const seen = str(d["last_seen_at"]);
        return (
          <Switch
            key={String(d["id"])}
            on={yes(d["active"])}
            onChange={(active) => void p.press(async () => { await port.update("devices", String(d["id"]), { active }); }).then((ok) => { if (ok) tell(t(active ? "tablets.isOn" : "tablets.isOff", { name: str(d["name"]) ?? "" })); })}
            label={<bdi>{str(d["name"])}</bdi>}
            sub={<>{nameIn(house.places, String(d["location_id"]))} · {seen === null ? t("tablets.never") : rich("tablets.seen", { when: f.when(seen) })}{str(d["user_id"]) === null ? <> · <b>{t("tablets.noUser")}</b></> : null}</>}
          />
        );
      })}
      {devices.length === 0 ? <p className="sub">{t("tablets.none")}</p> : null}
      <Note tone="t-n" icon="lock">{t("tablets.signIn")}</Note>
      <Problem error={adding ? null : p.error} />
      {adding ? (
        <Ask title={t("tablets.add")} yes={t("s.save")} no={t("s.cancel")} busy={p.busy} disabled={form.name.trim() === "" || form.place === ""} error={p.error} onNo={() => setAdding(false)} onYes={() => void add()}>
          <TextField label={t("s.name")} hint={t("tablets.nameHint")} value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Select label={t("s.location")} value={form.place} options={places.map((x) => ({ value: x.id, label: x.name }))} onChange={(place) => setForm({ ...form, place })} />
        </Ask>
      ) : null}
    </Panel>
  );
}
