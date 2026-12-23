/** One pack: so many classes for a price, what they are good for, how long, and whether it is the offer for newcomers. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Check, Note, TextField } from "../../../components/ui.tsx";
import { idOf, num, placesIn, str, yes, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { inGroup, slotOf } from "../../../staff/groups.ts";
import { Pair, Problem, Select, Switch } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell, useStaff } from "../../../staff/state.ts";
import { Groups } from "../places/Groups.tsx";
import { daysOf, monthsOf, type Shelf } from "../Prices.tsx";
import { amountOf } from "./PlanSheet.tsx";

export function PackSheet({ port, d, pack, onClose }: { port: StaffPort; d: Shelf; pack: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const places = useStaff((s) => s.places);
  const p = usePress();
  const lasts = num(pack?.["valid_days"]) ?? 365;
  const whole = monthsOf(lasts);
  const [form, setForm] = useState({
    name: str(pack?.["name"]) ?? "", about: str(pack?.["description"]) ?? "", price: num(pack?.["price"])?.toFixed(2) ?? "", classes: String(num(pack?.["classes"]) ?? 5), lasts: String(whole ?? lasts), unit: whole === null ? "day" : "month",
    // One kind of class, or a group of them: named together, since each names its own list.
    what: pack === null ? (d.groups[0] === undefined ? "" : `group:${String(d.groups[0]["id"])}`) : pack["covers"] === "item" ? `kind:${idOf(pack["class_type_id"]) ?? ""}` : `group:${idOf(pack["group_id"]) ?? ""}`,
    everywhere: pack === null || yes(pack["everywhere"]), intro: yes(pack?.["intro"]), active: pack === null || yes(pack["active"]),
  });
  const [at, setAt] = useState(() => new Set(pack === null ? [] : (placesIn(pack) ?? [])));
  const set = (patch: Partial<typeof form>) => setForm((now) => ({ ...now, ...patch }));
  const price = amountOf(form.price);
  const [classes, span] = [Number(form.classes), Number(form.lasts)];
  const days = form.unit === "month" ? daysOf(span) : span;
  const wrong = {
    price: price === null || !(price >= 1) ? t("form.amount") : undefined, classes: Number.isInteger(classes) && classes >= 1 && classes <= 50 ? undefined : t("form.between", { from: 1, to: 50 }),
    lasts: Number.isInteger(span) && days >= 1 && days <= 1830 ? undefined : t("form.between", { from: 1, to: form.unit === "month" ? 60 : 1830 }),
  };
  const short = wrong.lasts === undefined && days < 360 && !form.intro && d.house.settings["legal_profile"] === "de";
  const kinds = [...d.house.types.values()];
  const [sort, id] = [form.what.slice(0, form.what.indexOf(":")), form.what.slice(form.what.indexOf(":") + 1)];
  const there = sort === "kind" ? d.house.types.has(id) : d.groups.some((g) => String(g["id"]) === id);
  // A pack for a group nobody has put a class in would be good for nothing.
  const empty = there && sort === "group" && idOf(pack?.["group_id"]) !== id && !kinds.some((k) => inGroup(k, id));
  const good = form.name.trim() !== "" && there && !empty && Object.values(wrong).every((x) => x === undefined) && (form.everywhere || at.size > 0);
  const save = () => p.press(async () => {
    const values: Row = {
      name: form.name.trim(), description: form.about.trim() || null, price, classes, valid_days: days, covers: sort === "kind" ? "item" : slotOf(id, kinds, d.packs) === "wide_group_id" ? "type" : "category", class_type_id: sort === "kind" ? id : null, group_id: sort === "kind" ? null : id, everywhere: form.everywhere, only_at: form.everywhere ? null : [...at].join(","), intro: form.intro, active: form.active,
    };
    if (pack === null) await port.create("pack_products", { ...values, position: d.packs.length });
    else await port.update("pack_products", String(pack["id"]), values);
  }).then((ok) => { if (ok) { tell(t("s.saved")); onClose(); } });
  return (
    <Sheet title={pack === null ? t("pack.add") : <bdi>{str(pack["name"])}</bdi>} onClose={onClose} foot={<><Btn kind="quiet" onClick={onClose}>{t("s.cancel")}</Btn><Btn kind="primary" busy={p.busy} disabled={!good} onClick={() => void save()}>{t("s.save")}</Btn></>}>
      <TextField label={t("s.name")} value={form.name} maxLength={80} required onChange={(e) => set({ name: e.target.value })} />
      <TextField label={t("plan.about")} value={form.about} maxLength={300} onChange={(e) => set({ about: e.target.value })} />
      <Pair>
        <TextField label={t("plan.priceTax")} className="m" inputMode="decimal" value={form.price} error={form.price === "" ? undefined : wrong.price} onChange={(e) => set({ price: e.target.value })} />
        <TextField label={t("plan.classes")} type="number" min={1} max={50} className="m" value={form.classes} error={wrong.classes} onChange={(e) => set({ classes: e.target.value })} />
        <TextField label={t("pack.lasts")} type="number" min={1} className="m" value={form.lasts} error={wrong.lasts} onChange={(e) => set({ lasts: e.target.value })} />
        <Select label={t("plan.unit")} value={form.unit} options={(["month", "day"] as const).map((u) => ({ value: u, label: t(`unit.${u}`) }))} onChange={(unit) => set({ unit })} />
      </Pair>
      <Select label={t("pack.goodFor")} value={there ? form.what : ""} error={empty ? t("pack.emptyGroup") : undefined} hint={there ? undefined : t(d.groups.length + kinds.length === 0 ? "pack.noClasses" : "pack.choose")} options={[...(there ? [] : [{ value: "", label: "–" }]), ...d.groups.map((g) => ({ value: `group:${String(g["id"])}`, label: str(g["name"]) ?? "" })), ...kinds.map((k) => ({ value: `kind:${String(k["id"])}`, label: t("pack.onlyKind", { title: str(k["name"]) ?? "" }) }))]} onChange={(what) => set({ what })} />
      <Groups port={port} groups={d.groups} kinds={kinds} packs={d.packs} open={d.groups.length === 0 && kinds.length > 0} onMade={pack === null ? (made) => set({ what: `group:${made}` }) : undefined} />
      <Switch on={form.everywhere} onChange={(everywhere) => set({ everywhere })} label={t("plan.everywhere")} sub={form.everywhere ? undefined : t("pack.soldKeeps")} />
      {form.everywhere ? null : places.map((x) => <Check key={x.id} checked={at.has(x.id)} onChange={(on) => setAt((s) => { const next = new Set(s); if (on) next.add(x.id); else next.delete(x.id); return next; })} label={x.name} />)}
      <Switch on={form.intro} onChange={(intro) => set({ intro })} label={t("pack.intro")} sub={t("pack.introSub")} />
      {short ? <Note tone="t-warn" icon="scale">{t("pack.short")}</Note> : null}
      <Switch on={form.active} onChange={(active) => set({ active })} label={t("plan.onSale")} sub={t("pack.onSaleSub")} />
      <Problem error={p.error} />
    </Sheet>
  );
}
