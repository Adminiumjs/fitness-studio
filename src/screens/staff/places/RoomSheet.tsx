/** One room: where it is, how many it holds, and whether members pick their spot in it. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Note, TextField } from "../../../components/ui.tsx";
import { num, str, yes, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { nameIn } from "../../../staff/facts.ts";
import { Pair, Problem, Select, Switch } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell, useStaff } from "../../../staff/state.ts";
import type { Setup } from "../Places.tsx";

export function RoomSheet({ port, d, room, onClose }: { port: StaffPort; d: Setup; room: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const { places, place } = useStaff((s) => s);
  const p = usePress();
  const [name, setName] = useState(str(room?.["name"]) ?? "");
  const [where, setWhere] = useState(room === null ? (place ?? places[0]?.id ?? "") : String(room["location_id"]));
  const [size, setSize] = useState(String(num(room?.["places"]) ?? ""));
  const [pick, setPick] = useState(yes(room?.["pick_spot"]));
  const [active, setActive] = useState(room === null || yes(room["active"]));
  const n = Number(size);
  const good = Number.isInteger(n) && n >= 1 && n <= 500;
  const uses = room === null ? [] : [...d.house.types.values()].filter((k) => (num(k["places"]) ?? n) < n);
  const save = () => p.press(async () => {
    const values: Row = { name: name.trim(), location_id: where, places: n, pick_spot: pick, active };
    if (room === null) await port.create("rooms", { ...values, position: d.house.rooms.size });
    else await port.update("rooms", String(room["id"]), values);
  }).then((ok) => { if (ok) { tell(t("s.saved")); onClose(); } });
  return (
    <Sheet title={room === null ? t("room.add") : <bdi>{str(room["name"])}</bdi>} onClose={onClose} foot={<><Btn kind="quiet" onClick={onClose}>{t("s.cancel")}</Btn><Btn kind="primary" busy={p.busy} disabled={name.trim() === "" || !good || where === ""} onClick={() => void save()}>{t("s.save")}</Btn></>}>
      <TextField label={t("s.name")} value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} />
      <Pair>
        {/* A room with classes stays where it is: moving it would move them to another location's people. */}
        <Select label={t("location.one")} value={where} disabled={room !== null} options={places.some((x) => x.id === where) ? places.map((x) => ({ value: x.id, label: x.name })) : [{ value: where, label: nameIn(d.house.places, where) }]} onChange={setWhere} />
        <TextField label={t("room.placesLabel")} type="number" min={1} max={500} className="m" value={size} error={size !== "" && !good ? t("form.between", { from: 1, to: 500 }) : undefined} onChange={(e) => setSize(e.target.value)} />
      </Pair>
      <Switch on={pick} onChange={setPick} label={t("room.spots")} sub={t("room.spotsSub")} />
      <Switch on={active} onChange={setActive} label={t("room.inUse")} />
      {pick && !yes(room?.["pick_spot"]) ? <Note icon="layout-grid">{t("room.layNext")}</Note> : null}
      {uses.map((k) => <p key={String(k["id"])} className="tiny">{t("room.kindUses", { title: str(k["name"]) ?? "", n: num(k["places"])! })}</p>)}
      <Problem error={p.error} />
    </Sheet>
  );
}
