/** The tablets by the doors: which are in use and when each was last seen. A tablet switched off lets nobody in, at once. */
import { useState } from "react";

import { Btn, Note, TextField } from "../../../components/ui.tsx";
import { str, yes, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { nameIn, type House } from "../../../staff/facts.ts";
import { Ask, Panel, Problem, Select, Switch } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead, valueOf } from "../../../staff/read.ts";
import { tell, useStaff } from "../../../staff/state.ts";
import { signInTablet, SignInSelect } from "./SignIns.tsx";

export function Tablets({ port, house, devices, on, onSwitch }: { port: StaffPort; house: House; devices: Row[]; on: boolean; onSwitch: (on: boolean) => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const places = useStaff((s) => s.places);
  const p = usePress();
  const [adding, setAdding] = useState(false);
  const blank = { name: "", place: places[0]?.id ?? "", user: "" };
  const [form, setForm] = useState(blank);
  const signIns = valueOf(useRead(() => port.desk.signIns(), [port]));
  const [linking, setLinking] = useState<{ device: Row; user: string } | null>(null);
  const others = (but: Row | null) => devices.filter((d) => d !== but).map((d) => str(d["user_id"])).filter((x) => x !== null);
  const add = () => p.press(async () => {
    const made = await port.create("devices", { name: form.name.trim(), location_id: form.place });
    if (form.user !== "") await signInTablet(port, String(made["id"]), form.place, form.user);
  }).then((ok) => { if (ok) { setAdding(false); setForm(blank); tell(t("s.saved")); } });
  const link = ({ device, user }: { device: Row; user: string }) => p.press(async () => signInTablet(port, String(device["id"]), String(device["location_id"]), user || null)).then((ok) => { if (ok) { setLinking(null); tell(t("s.saved")); } });
  return (
    <Panel title={t("tablets.title")} id="set-tablets" right={places.length === 0 ? undefined : <Btn small icon="plus" onClick={() => setAdding(true)}>{t("tablets.add")}</Btn>}>
      <Switch on={on} onChange={onSwitch} label={t("tablets.on")} sub={t("tablets.onSub")} />
      {devices.map((d) => {
        const seen = str(d["last_seen_at"]);
        return (
          <div key={String(d["id"])} className="col" style={{ gap: 6 }}>
          <Switch
            on={yes(d["active"])}
            onChange={(active) => void p.press(async () => { await port.update("devices", String(d["id"]), { active }); }).then((ok) => { if (ok) tell(t(active ? "tablets.isOn" : "tablets.isOff", { name: str(d["name"]) ?? "" })); })}
            label={<bdi>{str(d["name"])}</bdi>}
            sub={<>{nameIn(house.places, String(d["location_id"]))} · {seen === null ? t("tablets.never") : rich("tablets.seen", { when: f.when(seen) })}{str(d["user_id"]) === null ? <> · <b>{t("tablets.noUser")}</b></> : null}</>}
          />
          {signIns === null ? null : <Btn small kind="quiet" icon="user-round" style={{ alignSelf: "flex-start" }} aria-label={t("tablets.pickFor", { name: str(d["name"]) ?? "" })} onClick={() => setLinking({ device: d, user: str(d["user_id"]) ?? "" })}>{t("tablets.pick")}</Btn>}
          </div>
        );
      })}
      {devices.length === 0 ? <p className="sub">{t("tablets.none")}</p> : null}
      <Note tone="t-n" icon="lock">{t("tablets.signIn")}</Note>
      <Problem error={adding || linking !== null ? null : p.error} />
      {linking !== null && signIns !== null ? (
        <Ask title={t("tablets.pickFor", { name: str(linking.device["name"]) ?? "" })} yes={t("s.save")} no={t("s.cancel")} busy={p.busy} error={p.error} onNo={() => { setLinking(null); p.clear(); }} onYes={() => void link(linking)}>
          <SignInSelect list={signIns} roles={["kiosk"]} taken={others(linking.device)} value={linking.user} onChange={(user) => setLinking({ ...linking, user })} />
        </Ask>
      ) : null}
      {adding ? (
        <Ask title={t("tablets.add")} yes={t("s.save")} no={t("s.cancel")} busy={p.busy} disabled={form.name.trim() === "" || form.place === ""} error={p.error} onNo={() => setAdding(false)} onYes={() => void add()}>
          <TextField label={t("s.name")} hint={t("tablets.nameHint")} value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Select label={t("s.location")} value={form.place} options={places.map((x) => ({ value: x.id, label: x.name }))} onChange={(place) => setForm({ ...form, place })} />
          {signIns === null ? null : <SignInSelect list={signIns} roles={["kiosk"]} taken={others(null)} value={form.user} onChange={(user) => setForm({ ...form, user })} />}
        </Ask>
      ) : null}
    </Panel>
  );
}
