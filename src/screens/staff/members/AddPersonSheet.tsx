/** Somebody new, typed at the desk; or somebody's details put right. A child is added from their guardian's record. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, TextField } from "../../../components/ui.tsx";
import { idOf, str, yes, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { todayOf } from "../../../staff/facts.ts";
import { Pair, Problem, Select } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell, useStaff } from "../../../staff/state.ts";

export function AddPersonSheet({ port, person = null, onClose }: { port: StaffPort; person?: Row | null; onClose: (id: string | null) => void }) {
  const { t } = useI18n();
  const { places, place } = useStaff((s) => s);
  const p = usePress();
  const [form, setForm] = useState({ name: str(person?.["name"]) ?? "", email: str(person?.["email"]) ?? "", phone: str(person?.["phone"]) ?? "", born: str(person?.["born_on"])?.slice(0, 10) ?? "", home: person === null ? (place ?? places[0]?.id ?? "") : (idOf(person["home_location_id"]) ?? "") });
  const set = (patch: Partial<typeof form>) => setForm((now) => ({ ...now, ...patch }));
  const child = person !== null && yes(person["minor"]) && str(person["email"]) === null;
  const mail = form.email.trim();
  const badMail = mail !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail);
  const save = async () => {
    let id: string | null = null;
    const ok = await p.press(async () => {
      const values: Row = { name: form.name.trim(), phone: form.phone.trim() || null, born_on: form.born || null, home_location_id: form.home || null, ...(child ? {} : { email: mail.toLowerCase() || null }) };
      const saved = person === null ? await port.create("people", { ...values, made_by: "desk" }) : await port.update("people", String(person["id"]), values);
      id = String(saved["id"]);
    });
    if (!ok) return;
    tell(t("s.saved"));
    onClose(id);
  };
  const homes = places.some((x) => x.id === form.home) || form.home === "" ? places : [...places, { id: form.home, name: "–" }];
  return (
    <Sheet title={person === null ? t("people.add") : <bdi>{str(person["name"])}</bdi>} onClose={() => onClose(null)} foot={<><Btn kind="quiet" onClick={() => onClose(null)}>{t("s.cancel")}</Btn><Btn kind="primary" busy={p.busy} disabled={form.name.trim() === "" || badMail || (person === null && mail === "")} onClick={() => void save()}>{t("s.save")}</Btn></>}>
      <TextField label={t("s.name")} value={form.name} maxLength={120} required autoComplete="off" onChange={(e) => set({ name: e.target.value })} />
      {child ? null : <TextField label={t("location.email")} type="email" hint={t("people.emailHint")} error={badMail ? t("form.email") : undefined} value={form.email} autoComplete="off" onChange={(e) => set({ email: e.target.value })} />}
      <Pair>
        <TextField label={t("location.phone")} type="tel" className="m" value={form.phone} autoComplete="off" onChange={(e) => set({ phone: e.target.value })} />
        <TextField label={t("people.born")} type="date" className="m" max={todayOf(port)} hint={t("people.bornHint")} value={form.born} onChange={(e) => set({ born: e.target.value })} />
      </Pair>
      <Select label={t("people.homeAt")} value={form.home} options={homes.map((x) => ({ value: x.id, label: x.name }))} onChange={(home) => set({ home })} />
      <Problem error={p.error} />
    </Sheet>
  );
}
