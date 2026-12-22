/** Public holidays copied into the studio's own closed days, each a day of its own, so one can be opened again. */
import { useState } from "react";

import { Chip, Note } from "../../../components/ui.tsx";
import type { Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { todayOf } from "../../../staff/facts.ts";
import { Ask, Pending, Select, Table } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead } from "../../../staff/read.ts";
import { tell, useStaff } from "../../../staff/state.ts";

export function Holidays({ port, closures, onClose }: { port: StaffPort; closures: Row[]; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const { places, place } = useStaff((s) => s);
  const owner = port.me().role === "owner";
  const [where, setWhere] = useState(place ?? (owner ? "" : (places[0]?.id ?? "")));
  const p = usePress();
  const read = useRead(() => port.desk.holidays(), [port]);
  const days = read.status === "ready" ? read.value.days.filter((d) => d.day >= todayOf(port)) : [];
  const have = (day: string) => closures.some((c) => String(c["from_on"]).slice(0, 10) === day && String(c["to_on"]).slice(0, 10) === day && (c["location_id"] == null || c["location_id"] === where));
  const copy = days.filter((d) => !have(d.day));
  return (
    <Ask title={t("shut.holidays")} yes={t("shut.copy", { n: copy.length })} no={t("s.cancel")} busy={p.busy} disabled={copy.length === 0} error={p.error} onNo={onClose} onYes={() => void p.press(async () => { for (const d of copy) await port.create("closures", { location_id: where === "" ? null : where, ...(owner ? { everywhere: where === "" } : {}), from_on: d.day, to_on: d.day, reason: d.name, active: true, ...(d.id === null ? {} : { holiday_id: Number(d.id) }) }); }).then((ok) => { if (ok) { tell(t("shut.copied", { n: copy.length })); onClose(); } })}>
      <Pending read={read} />
      {read.status === "ready" ? (
        <>
          <p className="sub">{rich("shut.calendar", { name: <b>{read.value.calendar}</b> })}</p>
          <Select label={t("shut.closeAt")} value={where} options={[...(owner ? [{ value: "", label: t("staff.allPlaces") }] : []), ...places.map((x) => ({ value: x.id, label: x.name }))]} onChange={setWhere} />
          <Table label={t("shut.holidays")} rows={days} rowKey={(d) => d.day} columns={[
            { head: t("shut.day"), figure: true, cell: (d) => f.day(d.day) },
            { head: t("shut.holiday"), main: true, cell: (d) => <bdi>{d.name}</bdi> },
            { head: "", cell: (d) => (have(d.day) ? <Chip>{t("shut.already")}</Chip> : <Chip tone="t-acc" icon="plus">{t("shut.willCopy")}</Chip>) },
          ]} />
          <Note icon="calendar-x">{t("shut.ownDays")}</Note>
        </>
      ) : null}
    </Ask>
  );
}
