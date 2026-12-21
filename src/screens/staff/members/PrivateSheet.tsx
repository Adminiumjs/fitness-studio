/** A private: a class of one, made for a person at the desk and booked in the same press. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Note, Radio, TextField } from "../../../components/ui.tsx";
import { num, str, yes, type Row } from "../../../data/rows.ts";
import { addDays, instantIn } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { Pays } from "../../../staff/desk.ts";
import { classesOn, firstName, nameIn, todayOf, type House } from "../../../staff/facts.ts";
import { Choices, Pair, Pending, Problem, Select, Waits } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead } from "../../../staff/read.ts";
import { tell, useStaff } from "../../../staff/state.ts";
import { PayPart, paysReady } from "../session/AddPerson.tsx";

export function PrivateSheet({ port, house, person, onClose }: { port: StaffPort; house: House; person: { id: string; name: string }; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const { places, place } = useStaff((s) => s);
  const kinds = [...house.types.values()].filter((k) => k["kind"] === "private" && yes(k["active"]));
  const rooms = [...house.rooms.values()].filter((r) => yes(r["active"]) && (place === null ? places.some((x) => x.id === r["location_id"]) : r["location_id"] === place));
  const [form, setForm] = useState({ kind: String(kinds[0]?.["id"] ?? ""), teacher: "", room: String(rooms[0]?.["id"] ?? ""), day: addDays(todayOf(port), 1), starts: "10:00", spot: "" });
  const [way, setWay] = useState<"single" | "held">("single");
  const [pays, setPays] = useState<Pays>({ by: "link" });
  const p = usePress();
  const set = (patch: Partial<typeof form>) => setForm((now) => ({ ...now, ...patch }));
  const kind = house.types.get(form.kind);
  const minutes = num(kind?.["minutes"]) ?? 50;
  const read = useRead(async () => ({ teach: (await port.rows("class_type_instructors")).map((r) => ({ kind: String(r["class_type_id"]), who: String(r["instructor_id"]) })), drops: await port.rows("drop_ins"), spots: (await port.rows("spots")).filter((s) => yes(s["active"])) }), [port]);
  const teachers = read.status !== "ready" ? [] : [...house.teachers.values()].filter((x) => yes(x["active"]) && read.value.teach.some((m) => m.kind === form.kind && m.who === String(x["id"])));
  const teacher = teachers.some((x) => String(x["id"]) === form.teacher) ? form.teacher : String(teachers[0]?.["id"] ?? "");
  const price = read.status !== "ready" ? 0 : (num(read.value.drops.find((x) => x["id"] === kind?.["drop_in_id"])?.["price"]) ?? 0);
  const spots = read.status !== "ready" || !yes(house.rooms.get(form.room)?.["pick_spot"]) ? [] : read.value.spots.filter((s) => String(s["room_id"]) === form.room);
  const good = form.kind !== "" && teacher !== "" && form.room !== "" && form.day !== "" && /^\d{2}:\d{2}$/.test(form.starts);
  const starts = good ? instantIn(form.day, form.starts, port.zone()) : null;
  const ends = starts === null ? null : new Date(Date.parse(starts) + minutes * 60_000).toISOString();
  // What this person can see in the way. Adminium judges again, over every location, when it is made.
  const clash = useRead(async () => (starts === null ? null : ((await classesOn(port, form.day)).find((c) => c.state !== "cancelled" && c.startsAt < ends! && starts < c.endsAt && (c.teacherId === teacher || c.roomId === form.room)) ?? null)), [port, starts, teacher, form.room]);
  const taken = clash.status === "ready" ? clash.value : null;
  const past = starts !== null && Date.parse(starts) <= port.now();
  const save = () => p.press(async () => {
    const made: Row = await port.create("sessions", { class_type_id: form.kind, room_id: form.room, instructor_id: teacher, starts_at: starts, ends_at: ends, places: 1, online_places: 0, list_on: false });
    try {
      await port.desk.book({ session: String(made["id"]), person: person.id, ...(way === "single" ? { way: "single" as const, pays } : {}), spot: form.spot === "" ? null : form.spot });
    } catch (error) {
      // No private without its person: the class made for them goes again.
      await port.update("sessions", String(made["id"]), { state: "cancelled", tell_members: false });
      throw error;
    }
  }).then((ok) => { if (ok) { tell(t("private.done", { name: person.name })); onClose(); } });
  if (!port.desk.open("book")) return <Sheet title={t("private.title")} onClose={onClose}><Waits door="book" /></Sheet>;
  if (kinds.length === 0) return <Sheet title={t("private.title")} onClose={onClose}><p className="sub">{t("private.noKind")}</p></Sheet>;
  return (
    <Sheet title={t("private.title")} onClose={onClose} foot={<><Btn kind="quiet" onClick={onClose}>{t("s.cancel")}</Btn><Btn kind="primary" busy={p.busy} disabled={!good || past || taken !== null || (way === "single" && !paysReady(pays))} onClick={() => void save()}>{t(way === "single" && pays.by === "link" ? "private.doLink" : "private.do")}</Btn></>}>
      <p className="sub">{rich("private.for", { name: <b><bdi>{person.name}</bdi></b> })}</p>
      <Pending read={read} />
      <Pair>
        {kinds.length > 1 ? <Select label={t("weekly.type")} value={form.kind} options={kinds.map((k) => ({ value: String(k["id"]), label: str(k["name"]) ?? "" }))} onChange={(k) => set({ kind: k })} /> : null}
        <Select label={t("s.instructor")} value={teacher} options={teachers.map((x) => ({ value: String(x["id"]), label: str(x["name"]) ?? "" }))} onChange={(x) => set({ teacher: x })} />
        <Select label={t("s.room")} value={form.room} options={rooms.map((r) => ({ value: String(r["id"]), label: str(r["name"]) ?? "" }))} onChange={(x) => set({ room: x, spot: "" })} />
        <TextField label={t("shut.day")} type="date" className="m" min={todayOf(port)} value={form.day} onChange={(e) => set({ day: e.target.value })} />
        <TextField label={t("weekly.start")} type="time" className="m" hint={rich("rule.minutes", { n: minutes })} value={form.starts} onChange={(e) => set({ starts: e.target.value })} />
        {spots.length > 0 ? <Select label={t("s.spot")} value={form.spot} options={[{ value: "", label: t("private.anySpot") }, ...spots.map((s) => ({ value: String(s["id"]), label: str(s["name"]) ?? "" }))]} onChange={(x) => set({ spot: x })} /> : null}
      </Pair>
      {past ? <Note tone="t-warn" icon="clock">{t("private.past")}</Note> : taken !== null ? <Note tone="t-danger" icon="circle-alert" live>{rich(taken.teacherId === teacher ? "private.teacherBusy" : "private.roomBusy", { title: <bdi>{taken.title}</bdi>, time: f.span(taken.startsAt, taken.endsAt) })}</Note> : starts !== null && clash.status === "ready" ? <Note tone="t-pos" icon="circle-check" live>{t("private.free", { name: firstName(nameIn(house.teachers, teacher)), room: nameIn(house.rooms, form.room) })}</Note> : null}
      <Choices legend={t("private.how")}>
        <Radio name="pway" checked={way === "single"} onChange={() => setWay("single")} label={rich("private.single", { amount: f.money(price) })} />
        <Radio name="pway" checked={way === "held"} onChange={() => setWay("held")} label={t("private.held")} sub={t("private.heldSub")} />
      </Choices>
      {way === "single" ? <PayPart house={house} name={firstName(person.name)} amount={price} value={pays} onChange={setPays} /> : null}
      <Problem error={p.error} />
    </Sheet>
  );
}
