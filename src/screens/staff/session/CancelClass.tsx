/**
 * The studio calls a class off, or every class of closed days. What everybody paid with always comes back, with no mark and
 * no fee: there is no switch for it. Whether people are told, and what they are told, is asked.
 */
import { useState } from "react";

import { Mono } from "../../../components/ui.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { firstName, nameIn, rowsFor, type House, type Klass } from "../../../staff/facts.ts";
import { Ask, Switch, TextArea } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";

/** Until Adminium closes a cancelled class's bookings by itself, the page does it, a booking at a time. */
export async function callOff(port: StaffPort, klass: Klass, note: string, told: boolean): Promise<void> {
  await port.update("sessions", klass.id, { state: "cancelled", tell_members: told, ...(note.trim() === "" ? {} : { change_note: note.trim() }) });
  const standing = await rowsFor(port, "bookings", "session_id", [klass.id], [{ column: "state", op: "in", value: ["held", "booked"] }]);
  for (const b of standing) await port.update("bookings", String(b["id"]), { state: "class_cancelled" });
}

export function CancelClass({ port, house, classes, onClose }: { port: StaffPort; house: House; classes: Klass[]; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  const [told, setTold] = useState(true);
  const [note, setNote] = useState("");
  const [at, setAt] = useState(0);
  const people = classes.reduce((n, c) => n + c.booked, 0);
  const one = classes.length === 1 ? classes[0]! : null;
  return (
    <Ask
      title={one !== null ? t("off.title") : t("off.titleMany", { n: classes.length })}
      yes={one !== null ? t("off.do") : t("off.doMany", { n: classes.length })} no={t("off.keep")} danger busy={p.busy} error={p.error} onNo={onClose}
      onYes={() => void p.press(async () => { for (const [i, c] of classes.entries()) { setAt(i + 1); await callOff(port, c, note, told); } }).then((ok) => { if (ok) { tell(t("off.done")); onClose(); } })}
    >
      {one !== null ? (
        <p className="sub">
          <b>{one.title} · {f.day(one.startsAt)} <Mono>{f.span(one.startsAt, one.endsAt)}</Mono></b> · {nameIn(house.rooms, one.roomId)}
          {one.teacherId === null ? null : <> · {t("s.with", { name: firstName(nameIn(house.teachers, one.teacherId)) })}</>} · {rich("s.nBooked", { n: people })}
        </p>
      ) : <ul className="col" style={{ gap: 6 }}>{classes.map((c) => <li key={c.id} className="tiny"><b>{c.title}</b> <Mono>{f.when(c.startsAt)}</Mono> · {rich("s.nBooked", { n: c.booked })}</li>)}</ul>}
      <p><b>{t("off.back")}</b> {t("off.backSub")}</p>
      <Switch on={told} onChange={setTold} label={t("off.tell")} sub={t("off.tellSub", { n: people })} />
      {told ? <TextArea label={t("off.note")} hint={t("off.noteHint")} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /> : null}
      <p className="tiny">{t("off.stays")}</p>
      {p.busy && one === null ? <p className="tiny" role="status">{t("off.progress", { n: at, of: classes.length })}</p> : null}
    </Ask>
  );
}
