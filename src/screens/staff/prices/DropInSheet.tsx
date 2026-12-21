/** The price of one class without a pack or a membership. */
import { useState } from "react";

import { TextField } from "../../../components/ui.tsx";
import { num, str, yes, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { Ask, Switch } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";
import type { Shelf } from "../Prices.tsx";
import { amountOf } from "./PlanSheet.tsx";

export function DropInSheet({ port, d, drop, onClose }: { port: StaffPort; d: Shelf; drop: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const p = usePress();
  const [name, setName] = useState(str(drop?.["name"]) ?? "");
  const [price, setPrice] = useState(num(drop?.["price"])?.toFixed(2) ?? "");
  const [desk, setDesk] = useState(yes(drop?.["desk_only"]));
  const [active, setActive] = useState(drop === null || yes(drop["active"]));
  const amount = amountOf(price);
  const good = amount !== null && amount >= 0.01;
  const save = () => p.press(async () => {
    const values: Row = { name: name.trim(), price: amount, desk_only: desk, active };
    if (drop === null) await port.create("drop_ins", { ...values, position: d.drops.length });
    else await port.update("drop_ins", String(drop["id"]), values);
  }).then((ok) => { if (ok) { tell(t("s.saved")); onClose(); } });
  return (
    <Ask title={drop === null ? t("dropin.add") : <bdi>{str(drop["name"])}</bdi>} yes={t("s.save")} no={t("s.cancel")} busy={p.busy} disabled={name.trim() === "" || !good} error={p.error} onNo={onClose} onYes={() => void save()}>
      <TextField label={t("s.name")} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      <TextField label={t("plan.priceTax")} className="m" inputMode="decimal" hint={t("dropin.new")} value={price} error={price !== "" && !good ? t("form.amount") : undefined} onChange={(e) => setPrice(e.target.value)} />
      <Switch on={desk} onChange={setDesk} label={t("dropin.deskOnly")} sub={t("dropin.deskOnlySub")} />
      <Switch on={active} onChange={setActive} label={t("plan.onSale")} />
    </Ask>
  );
}
