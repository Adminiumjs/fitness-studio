/** Somebody else teaches this one class. Only the teacher changes, and a change of the weekly class leaves it as it is. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Note, Radio } from "../../../components/ui.tsx";
import { yes } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { classesOn, firstName, isPast, nameIn, type House, type Klass } from "../../../staff/facts.ts";
import { dayIn } from "../../../i18n/format.ts";
import { Ask, Choices, Pending, Switch, Waits } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";

export function Substitute({ port, house, klass, onClose }: { port: StaffPort; house: House; klass: Klass; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  const usual = klass.usualId ?? klass.teacherId;
  const [who, setWho] = useState(klass.teacherId);
  const [told, setTold] = useState(true);
  const read = useRead(async () => {
    const [may, day] = await Promise.all([port.rows("class_type_instructors", { where: [{ column: "class_type_id", op: "eq", value: klass.typeId }] }), classesOn(port, dayIn(klass.startsAt, port.zone()))]);
    // Only the classes the reader may see: Adminium judges the rest when the change is saved.
    const busy = new Map(day.filter((c) => c.id !== klass.id && c.state !== "cancelled" && c.startsAt < klass.endsAt && klass.startsAt < c.endsAt && c.teacherId !== null).map((c) => [c.teacherId!, c]));
    const ids = [...new Set([...(usual === null ? [] : [usual]), ...may.map((m) => String(m["instructor_id"]))])].filter((id) => yes(house.teachers.get(id)?.["active"]) || id === klass.teacherId);
    return { ids, busy };
  }, [port, klass.id]);
  const name = nameIn(house.teachers, who);
  if (port.me().role !== "owner" && !port.desk.open("substitute")) return <Sheet title={t("sub.title")} onClose={onClose}><Waits door="substitute" /></Sheet>;
  const save = () => p.press(async () => {
    await port.update("sessions", klass.id, { instructor_id: who, usual_instructor_id: who === usual ? null : usual, tell_members: told });
  });
  return (
    <Ask title={rich("sub.head", { title: <bdi>{klass.title}</bdi>, when: f.when(klass.startsAt) })} yes={t("sub.save")} no={t("s.cancel")} busy={p.busy} disabled={who === klass.teacherId || who === null || isPast(port, klass.endsAt)} error={p.error} onNo={onClose} onYes={() => void save().then((ok) => { if (ok) { tell(t("sub.done")); onClose(); } })}>
      <p className="sub">{nameIn(house.rooms, klass.roomId)}, {nameIn(house.places, klass.placeId)}{usual === null ? null : <> · {rich("sub.onTimetable", { name: <bdi>{nameIn(house.teachers, usual)}</bdi> })}</>}</p>
      <Pending read={read} />
      {read.status === "ready" ? (
        <Choices legend={t("sub.who")}>
          {read.value.ids.map((id) => {
            const taken = read.value.busy.get(id);
            return <Radio key={id} name="sub" checked={who === id} onChange={() => setWho(id)} label={<bdi>{nameIn(house.teachers, id)}</bdi>} sub={taken !== undefined ? rich("sub.busy", { title: <bdi>{taken.title}</bdi>, time: f.time(taken.startsAt) }) : id === usual ? t("sub.usual") : t("sub.teaches", { title: klass.title })} />;
          })}
        </Choices>
      ) : null}
      {who !== null ? <div className="s-quote"><span className="tiny">{t("sub.membersSee")}</span><br /><b>{klass.title} · {t(who === usual ? "s.with" : "s.withSub", { name: firstName(name) })}</b></div> : null}
      <Switch on={told} onChange={setTold} label={t("sub.tell", { n: klass.booked })} sub={t("sub.tellSub")} />
      <Note tone="t-n">{t("sub.note", { name: firstName(name) })}</Note>
    </Ask>
  );
}
