/**
 * Days nothing runs, at one location; everywhere is the owner's to close. Empty classes go by themselves. A class somebody is
 * in stays until a person calls it off, so the same press offers to: everybody then gets back what they paid with.
 */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Note, TextField } from "../../../components/ui.tsx";
import { idOf, str, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { klassOf, rowsFor, todayOf, type House, type Klass } from "../../../staff/facts.ts";
import { Pair, Pending, Problem, Select } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead } from "../../../staff/read.ts";
import { tell, useStaff } from "../../../staff/state.ts";
import { CancelClass } from "../session/CancelClass.tsx";
import { Outcome } from "./Outcome.tsx";

export function ClosureSheet({ port, house, closure, onClose }: { port: StaffPort; house: House; closure: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const { places, place } = useStaff((s) => s);
  const owner = port.me().role === "owner";
  const [where, setWhere] = useState(closure === null ? (place ?? (owner ? "" : (places[0]?.id ?? ""))) : (idOf(closure["location_id"]) ?? ""));
  const [from, setFrom] = useState(closure === null ? "" : String(closure["from_on"]).slice(0, 10));
  const [to, setTo] = useState(closure === null ? "" : String(closure["to_on"]).slice(0, 10));
  const [reason, setReason] = useState(str(closure?.["reason"]) ?? "");
  const [left, setLeft] = useState<Klass[] | null>(null);
  const p = usePress();
  const last = to === "" ? from : to;
  const dated = from !== "" && last >= from;
  const values: Row = { location_id: where === "" ? null : where, ...(owner ? { everywhere: where === "" } : {}), from_on: from, to_on: last, reason: reason.trim(), active: true };
  const seen = port.desk.open("preview");
  const preview = useRead(() => (dated && seen ? port.desk.previewClosure(values, closure === null ? null : String(closure["id"])) : Promise.resolve(null)), [dated, where, from, last]);
  const held = preview.status === "ready" ? (preview.value?.rows.filter((r) => r.what === "kept" && r.id !== null) ?? []) : [];
  const save = () => p.press(async () => {
    if (closure === null) await port.create("closures", values);
    else await port.update("closures", String(closure["id"]), values);
    const classes = (await rowsFor(port, "sessions", "id", held.map((r) => r.id!))).map(klassOf).filter((c) => c.state === "planned");
    tell(t("shut.saved"));
    if (classes.length > 0) setLeft(classes);
    else onClose();
  });
  const lift = () => p.press(async () => { await port.update("closures", String(closure!["id"]), { active: false }); }).then((ok) => { if (ok) { tell(t("shut.lifted")); onClose(); } });
  if (left !== null) return <CancelClass port={port} house={house} classes={left} onClose={onClose} />;
  return (
    <Sheet title={t(closure === null ? "shut.add" : "shut.title")} onClose={onClose} foot={<>{closure === null ? null : <Btn kind="quiet" busy={p.busy} onClick={() => void lift()}>{t("shut.lift")}</Btn>}<span className="grow" /><Btn kind="primary" busy={p.busy} disabled={!dated || reason.trim() === "" || (!owner && where === "")} onClick={() => void save()}>{t("shut.save")}</Btn></>}>
      <Select label={t("shut.where")} value={where} hint={owner ? undefined : t("shut.ownerAll")} options={[...(owner ? [{ value: "", label: t("staff.allPlaces") }] : []), ...places.map((x) => ({ value: x.id, label: x.name }))]} onChange={setWhere} />
      <Pair>
        <TextField label={t("shut.from")} type="date" className="m" min={closure === null ? todayOf(port) : undefined} value={from} onChange={(e) => setFrom(e.target.value)} />
        <TextField label={t("shut.to")} type="date" className="m" min={from} hint={t("shut.toHint")} value={to} error={to !== "" && from !== "" && to < from ? t("shut.order") : undefined} onChange={(e) => setTo(e.target.value)} />
      </Pair>
      <TextField label={t("shut.why")} hint={t("shut.whyHint")} value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} />
      {dated && seen ? preview.status === "ready" && preview.value !== null ? <Outcome preview={preview.value} /> : <Pending read={preview} /> : null}
      {held.length > 0 ? <Note tone="t-warn" icon="users-round">{t("shut.held", { n: held.length })}</Note> : null}
      {!seen ? <Note tone="t-n">{t("waits.preview")}</Note> : null}
      <Problem error={p.error} />
    </Sheet>
  );
}
