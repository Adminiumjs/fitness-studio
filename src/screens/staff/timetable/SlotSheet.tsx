/**
 * One class of the week. Saving asks which classes are meant, the next one alone or this and all later ones, and shows what
 * that does to each before anything is written. A class somebody is in is never taken away here.
 */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Note, Radio, TextField } from "../../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import { addDays, dayIn, instantIn } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { klassOf, nameIn, todayOf, type House } from "../../../staff/facts.ts";
import { Choices, Pair, Pending, Problem, Select } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";
import { DAYS, dayName } from "../Timetable.tsx";
import { Outcome } from "./Outcome.tsx";

interface Form { type: string; teacher: string; room: string; weekday: string; starts: string; minutes: string; places: string; online: string; from: string }

export function SlotSheet({ port, house, slot, rooms, room, onClose }: { port: StaffPort; house: House; slot: Row | null; rooms: Row[]; room?: string; onClose: () => void }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const today = todayOf(port);
  const first = rooms.find((r) => String(r["id"]) === room) ?? rooms[0];
  const [form, setForm] = useState<Form>(() => ({
    type: slot === null ? "" : String(slot["class_type_id"]), teacher: idOf(slot?.["instructor_id"]) ?? "", room: slot === null ? String(first?.["id"] ?? "") : String(slot["room_id"]), weekday: str(slot?.["weekday"]) ?? "mon", starts: str(slot?.["starts"]) ?? "18:00",
    minutes: String(num(slot?.["minutes"]) ?? 50), places: String(num(slot?.["places"]) ?? num(first?.["places"]) ?? ""), online: str(slot?.["online_places"]) ?? "", from: slot === null ? addDays(today, 1) : String(slot["from_on"]).slice(0, 10),
  }));
  const [step, setStep] = useState<"form" | "which" | "end">("form");
  const [scope, setScope] = useState<"one" | "later">("later");
  const p = usePress();
  const set = (patch: Partial<Form>) => setForm((now) => ({ ...now, ...patch }));
  const theRoom = house.rooms.get(form.room);
  const may = useRead(async () => ({
    teach: (await port.rows("class_type_instructors")).map((r) => ({ type: String(r["class_type_id"]), who: String(r["instructor_id"]) })),
    next: slot === null ? [] : (await port.rows("sessions", { where: [{ column: "slot_id", op: "eq", value: slot["id"] }, { column: "starts_at", op: "gte", value: new Date(port.now()).toISOString() }] })).map(klassOf).filter((c) => c.state === "planned").sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
  }), [port]);
  const next = may.status === "ready" ? may.value.next[0] : undefined;
  const types = [...house.types.values()].filter((x) => (yes(x["active"]) && x["kind"] !== "private") || String(x["id"]) === form.type);
  const teachers = may.status !== "ready" ? [] : [...house.teachers.values()].filter((x) => (yes(x["active"]) && may.value.teach.some((m) => m.type === form.type && m.who === String(x["id"]))) || String(x["id"]) === form.teacher);
  const [minutes, places] = [Number(form.minutes), Number(form.places)];
  const roomHas = num(theRoom?.["places"]) ?? 500;
  const online = form.online.trim() === "" ? null : Number(form.online);
  const wrong = {
    type: form.type === "" ? t("form.pick") : undefined, starts: /^\d{2}:\d{2}$/.test(form.starts) ? undefined : t("form.time"), minutes: Number.isInteger(minutes) && minutes >= 5 && minutes <= 480 ? undefined : t("form.between", { from: 5, to: 480 }),
    places: Number.isInteger(places) && places >= 1 && places <= roomHas ? undefined : t("form.between", { from: 1, to: roomHas }), online: online === null || (Number.isInteger(online) && online >= 0 && online <= places) ? undefined : t("form.between", { from: 0, to: places }),
  };
  const good = Object.values(wrong).every((x) => x === undefined) && form.room !== "";
  const values: Row = { class_type_id: form.type, instructor_id: form.teacher === "" ? null : form.teacher, room_id: form.room, weekday: form.weekday, starts: form.starts, minutes, places, online_places: online, ...(slot === null ? { from_on: form.from } : {}) };
  // From the day of the class it was opened from: earlier ones stay as they are.
  const since = next === undefined ? today : dayIn(next.startsAt, port.zone());
  const seen = port.desk.open("preview");
  const sent: Row = step === "end" ? { active: false } : slot !== null && seen ? { ...values, changes_from: since } : values;
  const looks = step !== "form" && scope === "later" && seen;
  const preview = useRead(() => (looks ? port.desk.previewSlot(sent, slot === null ? null : String(slot["id"])) : Promise.resolve(null)), [looks, step, JSON.stringify(sent)]);
  const save = () => p.press(async () => {
    if (slot !== null && step === "which" && scope === "one") {
      const starts = instantIn(addDays(dayIn(next!.startsAt, port.zone()), DAYS.indexOf(form.weekday as "mon") - DAYS.indexOf(String(slot["weekday"]) as "mon")), form.starts, port.zone());
      const moved = starts !== next!.startsAt || minutes !== num(slot["minutes"]);
      const teacher = form.teacher === "" ? null : form.teacher;
      await port.update("sessions", next!.id, {
        ...(moved ? { starts_at: starts, ends_at: new Date(Date.parse(starts) + minutes * 60_000).toISOString() } : {}), ...(form.room === next!.roomId ? {} : { room_id: form.room }), ...(places === next!.places ? {} : { places }),
        ...(teacher === next!.teacherId ? {} : { instructor_id: teacher, usual_instructor_id: next!.usualId ?? next!.teacherId }),
      });
    } else if (slot === null) await port.create("timetable_slots", sent);
    else await port.update("timetable_slots", String(slot["id"]), sent);
  }).then((ok) => {
    if (!ok) return;
    tell(t(step === "end" ? "weekly.ended" : slot === null ? "weekly.added" : "weekly.saved"));
    onClose();
  });
  const title = slot === null ? t("weekly.new") : <>{dayName(locale, String(slot["weekday"]))} {String(slot["starts"])} {nameIn(house.types, String(slot["class_type_id"]))}</>;
  if (step !== "form")
    return (
      <Sheet
        title={step === "end" ? rich("weekly.endTitle", { what: title }) : t(slot === null ? "weekly.new" : "weekly.which")}
        onClose={onClose}
        foot={<><Btn kind="quiet" onClick={() => { setStep("form"); p.clear(); }}>{t("s.back")}</Btn><Btn kind={step === "end" ? "danger" : "primary"} busy={p.busy} disabled={looks && preview.status !== "ready"} onClick={() => void save()}>{t(step === "end" ? "weekly.endDo" : slot === null ? "weekly.addDo" : "weekly.saveDo")}</Btn></>}
      >
        {step === "which" && slot !== null ? (
          <Choices legend={t("weekly.whichClasses")}>
            {next !== undefined ? <Radio name="scope" checked={scope === "one"} onChange={() => setScope("one")} label={t("weekly.one")} sub={rich("weekly.oneSub", { when: f.when(next.startsAt) })} /> : null}
            <Radio name="scope" checked={scope === "later"} onChange={() => setScope("later")} label={t("weekly.later")} sub={rich("weekly.laterSub", { day: f.day(since) })} />
          </Choices>
        ) : null}
        {step === "which" && scope === "one" && form.type !== next?.typeId ? <Note tone="t-warn" icon="circle-alert">{t("weekly.kindStays")}</Note> : null}
        {looks ? preview.status === "ready" && preview.value !== null ? <Outcome preview={preview.value} /> : <Pending read={preview} /> : !seen && scope === "later" ? <Note tone="t-n">{t("waits.preview")}</Note> : null}
        <p className="tiny">{t("weekly.never")}</p>
        <Problem error={p.error} />
      </Sheet>
    );
  return (
    <Sheet title={title} onClose={onClose} foot={<>{slot === null ? null : <Btn kind="quiet" onClick={() => { setScope("later"); setStep("end"); }}>{t("weekly.end")}</Btn>}<span className="grow" /><Btn kind="primary" disabled={!good} onClick={() => setStep("which")}>{t(slot === null ? "weekly.next" : "s.save")}</Btn></>}>
      {slot === null ? null : <p className="sub">{rich("weekly.since", { place: <bdi>{nameIn(house.places, String(slot["location_id"]))}</bdi>, day: f.day(form.from) })}</p>}
      <Pair>
        <Select label={t("weekly.type")} value={form.type} error={wrong.type === undefined || form.type !== "" ? undefined : null} options={[...(form.type === "" ? [{ value: "", label: t("form.choose") }] : []), ...types.map((x) => ({ value: String(x["id"]), label: str(x["name"]) ?? "" }))]} onChange={(type) => { const picked = house.types.get(type); set({ type, minutes: String(num(picked?.["minutes"]) ?? form.minutes), places: String(Math.min(num(picked?.["places"]) ?? roomHas, roomHas)), teacher: may.status === "ready" && may.value.teach.some((m) => m.type === type && m.who === form.teacher) ? form.teacher : "" }); }} />
        <Select label={t("s.instructor")} hint={t("weekly.mayTeach")} value={form.teacher} options={[{ value: "", label: t("weekly.nobody") }, ...teachers.map((x) => ({ value: String(x["id"]), label: str(x["name"]) ?? "" }))]} onChange={(teacher) => set({ teacher })} />
        <Select label={t("s.room")} value={form.room} options={rooms.map((r) => ({ value: String(r["id"]), label: `${str(r["name"]) ?? ""}${new Set(rooms.map((x) => x["location_id"])).size > 1 ? ` · ${nameIn(house.places, String(r["location_id"]))}` : ""}` }))} onChange={(id) => set({ room: id, places: String(Math.min(places || 500, num(house.rooms.get(id)?.["places"]) ?? 500)) })} />
        <Select label={t("weekly.weekday")} value={form.weekday} options={DAYS.map((d) => ({ value: d, label: dayName(locale, d) }))} onChange={(weekday) => set({ weekday })} />
        <TextField label={t("weekly.start")} type="time" className="m" value={form.starts} error={wrong.starts} onChange={(e) => set({ starts: e.target.value })} />
        <TextField label={t("weekly.minutes")} type="number" min={5} max={480} className="m" value={form.minutes} error={wrong.minutes} onChange={(e) => set({ minutes: e.target.value })} />
        <TextField label={t("room.placesLabel")} type="number" min={1} max={roomHas} className="m" hint={rich("weekly.roomHas", { n: roomHas })} value={form.places} error={wrong.places} onChange={(e) => set({ places: e.target.value })} />
        <TextField label={t("weekly.online")} type="number" min={0} className="m" hint={t("weekly.onlineHint")} value={form.online} error={wrong.online} onChange={(e) => set({ online: e.target.value })} />
        {slot === null ? <TextField label={t("weekly.firstDay")} type="date" className="m" min={today} value={form.from} onChange={(e) => set({ from: e.target.value })} /> : null}
      </Pair>
    </Sheet>
  );
}
