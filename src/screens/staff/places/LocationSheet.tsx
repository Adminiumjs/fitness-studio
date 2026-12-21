/** One location: how to find and reach it, and the booking rules it has for itself. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, TextField } from "../../../components/ui.tsx";
import { str, yes, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import type { House } from "../../../staff/facts.ts";
import { placesOf } from "../../../staff/facts.ts";
import { Pair, Problem, Switch, TextArea } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { staff, tell } from "../../../staff/state.ts";
import { OwnRules, rulesFrom, rulesGood, ruleValues } from "./OwnRules.tsx";

const WORDS = ["name", "address", "phone", "email", "directions"] as const;

export function LocationSheet({ port, house, location, onClose }: { port: StaffPort; house: House; location: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const p = usePress();
  const [form, setForm] = useState(() => Object.fromEntries(WORDS.map((c) => [c, str(location?.[c]) ?? ""])) as Record<(typeof WORDS)[number], string>);
  const [rules, setRules] = useState(() => rulesFrom(location));
  const [active, setActive] = useState(location === null || yes(location["active"]));
  const set = (c: (typeof WORDS)[number]) => (e: { target: { value: string } }) => setForm((now) => ({ ...now, [c]: e.target.value }));
  const save = () => p.press(async () => {
    const values: Row = { ...Object.fromEntries(WORDS.map((c) => [c, form[c].trim() === "" ? null : form[c].trim()])), ...ruleValues(rules), active };
    if (location === null) await port.create("locations", { ...values, position: house.places.size });
    else await port.update("locations", String(location["id"]), values);
    staff.set({ places: await placesOf(port) });
  }).then((ok) => { if (ok) { tell(t("s.saved")); onClose(); } });
  return (
    <Sheet title={location === null ? t("location.add") : <bdi>{str(location["name"])}</bdi>} onClose={onClose} foot={<><Btn kind="quiet" onClick={onClose}>{t("s.cancel")}</Btn><Btn kind="primary" busy={p.busy} disabled={form.name.trim() === "" || !rulesGood(rules)} onClick={() => void save()}>{t("s.save")}</Btn></>}>
      <TextField label={t("s.name")} value={form.name} maxLength={60} required onChange={set("name")} />
      <TextField label={t("location.address")} value={form.address} maxLength={200} onChange={set("address")} />
      <Pair>
        <TextField label={t("location.phone")} type="tel" className="m" value={form.phone} maxLength={32} onChange={set("phone")} />
        <TextField label={t("location.email")} type="email" value={form.email} maxLength={254} onChange={set("email")} />
      </Pair>
      <TextArea label={t("location.directions")} hint={t("location.directionsHint")} value={form.directions} maxLength={300} onChange={set("directions")} />
      <OwnRules house={house} form={rules} onChange={setRules} words={t("rule.order")} />
      <Switch on={active} onChange={setActive} label={t("location.open")} sub={t("location.openSub")} />
      <Problem error={p.error} />
    </Sheet>
  );
}
