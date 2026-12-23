/** Who somebody who teaches is: their name, what members read, what and where they teach. Their sign-in is made in Adminium and picked here. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Check, Note, TextField } from "../../../components/ui.tsx";
import { str, yes, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { Pair, Problem, Switch, TextArea } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead, valueOf } from "../../../staff/read.ts";
import { tell, useStaff } from "../../../staff/state.ts";
import type { Team } from "../Instructors.tsx";
import { SignInSelect } from "../settings/SignIns.tsx";

export function InstructorSheet({ port, d, teacher, onClose }: { port: StaffPort; d: Team; teacher: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const places = useStaff((s) => s.places);
  const p = usePress();
  const [form, setForm] = useState({ name: str(teacher?.["name"]) ?? "", teaches: str(teacher?.["teaches"]) ?? "", bio: str(teacher?.["bio"]) ?? "", since: str(teacher?.["since_on"])?.slice(0, 10) ?? "", active: teacher === null || yes(teacher["active"]) });
  const mine = (rows: Row[]) => rows.filter((r) => teacher !== null && String(r["instructor_id"]) === String(teacher["id"]));
  const [hadKinds, hadPlaces] = [mine(d.teach), mine(d.where)];
  const [kinds, setKinds] = useState(() => new Set(hadKinds.map((r) => String(r["class_type_id"]))));
  const [at, setAt] = useState(() => new Set(hadPlaces.map((r) => String(r["location_id"]))));
  const set = (patch: Partial<typeof form>) => setForm((now) => ({ ...now, ...patch }));
  const flip = (id: string, on: boolean) => (now: Set<string>) => { const next = new Set(now); if (on) next.add(id); else next.delete(id); return next; };
  const signIns = valueOf(useRead(() => port.desk.signIns(), [port]));
  const [user, setUser] = useState(str(teacher?.["user_id"]) ?? "");
  const save = () => p.press(async () => {
    const values: Row = { name: form.name.trim(), teaches: form.teaches.trim() || null, bio: form.bio.trim() || null, since_on: form.since || null, active: form.active };
    const id = String((teacher === null ? await port.create("instructors", { ...values, position: d.teachers.length }) : await port.update("instructors", String(teacher["id"]), values))["id"]);
    for (const r of hadKinds) if (!kinds.has(String(r["class_type_id"]))) await port.remove("class_type_instructors", String(r["id"]));
    for (const k of kinds) if (!hadKinds.some((r) => String(r["class_type_id"]) === k)) await port.create("class_type_instructors", { class_type_id: k, instructor_id: id });
    for (const r of hadPlaces) if (!at.has(String(r["location_id"]))) await port.remove("instructor_locations", String(r["id"]));
    for (const x of at) if (!hadPlaces.some((r) => String(r["location_id"]) === x)) await port.create("instructor_locations", { instructor_id: id, location_id: x });
    if (signIns !== null && (user || null) !== str(teacher?.["user_id"])) await port.update("instructors", id, { user_id: user || null });
  }).then((ok) => { if (ok) { tell(t("s.saved")); onClose(); } });
  return (
    <Sheet title={teacher === null ? t("teacher.add") : <bdi>{str(teacher["name"])}</bdi>} onClose={onClose} foot={<><Btn kind="quiet" onClick={onClose}>{t("s.cancel")}</Btn><Btn kind="primary" busy={p.busy} disabled={form.name.trim() === ""} onClick={() => void save()}>{t("s.save")}</Btn></>}>
      <Pair>
        <TextField label={t("s.name")} value={form.name} maxLength={120} required autoComplete="off" onChange={(e) => set({ name: e.target.value })} />
        <TextField label={t("teacher.since")} type="date" className="m" value={form.since} onChange={(e) => set({ since: e.target.value })} />
      </Pair>
      <TextField label={t("teacher.line")} hint={t("teacher.lineHint")} value={form.teaches} maxLength={80} onChange={(e) => set({ teaches: e.target.value })} />
      <TextArea label={t("teacher.bio")} value={form.bio} maxLength={600} onChange={(e) => set({ bio: e.target.value })} />
      <p className="tiny">{t("teacher.photoAt")}</p>
      <fieldset className="col" style={{ gap: 8 }}>
        <legend className="lbl" style={{ marginBottom: 6 }}>{t("teacher.teaches")}</legend>
        {[...d.house.types.values()].map((k) => { const id = String(k["id"]); return <Check key={id} checked={kinds.has(id)} onChange={(on) => setKinds(flip(id, on))} label={<bdi>{str(k["name"])}</bdi>} />; })}
      </fieldset>
      <fieldset className="col" style={{ gap: 8 }}>
        <legend className="lbl" style={{ marginBottom: 6 }}>{t("shut.where")}</legend>
        {places.map((x) => <Check key={x.id} checked={at.has(x.id)} onChange={(on) => setAt(flip(x.id, on))} label={x.name} />)}
        <p className="tiny">{t("teacher.whereSub")}</p>
      </fieldset>
      <Switch on={form.active} onChange={(active) => set({ active })} label={t("teacher.active")} sub={t("teacher.activeSub")} />
      {signIns === null ? null : <SignInSelect list={signIns} roles={["instructor", "owner"]} taken={d.teachers.filter((x) => x !== teacher).map((x) => str(x["user_id"])).filter((x) => x !== null)} value={user} onChange={setUser} />}
      <Note tone="t-n" icon="lock">{t("teacher.signIn")}</Note>
      <Problem error={p.error} />
    </Sheet>
  );
}
