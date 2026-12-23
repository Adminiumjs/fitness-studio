/** One kind of class: how it is booked, for whom, what it says to members, who may teach it, and the rules it has for itself. */
import { useState } from "react";

import { CLASS_ICONS, classIcon } from "../../../components/icons.ts";
import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Check, Icon, Note, TextField } from "../../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import { placed } from "../../../staff/groups.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Pair, Problem, Select, Switch, TextArea } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";
import type { Setup } from "../Places.tsx";
import { clashWords, Groups } from "./Groups.tsx";
import { KIND_RULES, OwnRules, rulesFrom, rulesGood, ruleValues } from "./OwnRules.tsx";

const KINDS = ["class", "kids", "private"] as const;
const whole = (v: string, from: number, to: number) => v.trim() === "" || (Number.isInteger(Number(v)) && Number(v) >= from && Number(v) <= to);
const orNull = (v: string) => (v.trim() === "" ? null : Number(v));

export function KindSheet({ port, d, kind, onClose }: { port: StaffPort; d: Setup; kind: Row | null; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const p = usePress();
  const text = (c: string) => str(kind?.[c]) ?? "";
  const [form, setForm] = useState({ name: text("name"), kind: str(kind?.["kind"]) ?? "class", level: text("level"), minutes: text("minutes") || "50", about: text("about"), bring: text("bring"), age_from: text("age_from"), age_to: text("age_to"), places: text("places"), kept: text("kept_for_walk_ins") || "0", drop: idOf(kind?.["drop_in_id"]) ?? "", free: yes(kind?.["free"]), icon: classIcon(str(kind?.["icon"])), list: kind === null || yes(kind["list_on"]), active: kind === null || yes(kind["active"]) });
  const [rules, setRules] = useState(() => rulesFrom(kind, KIND_RULES));
  const had = d.teachers.filter((x) => kind !== null && x["class_type_id"] === kind["id"]);
  const [who, setWho] = useState(() => new Set(had.map((x) => String(x["instructor_id"]))));
  const [groups, setGroups] = useState(() => [idOf(kind?.["group_id"]), idOf(kind?.["wide_group_id"])].filter((x) => x !== null));
  const set = (patch: Partial<typeof form>) => setForm((now) => ({ ...now, ...patch }));
  const bad = {
    minutes: form.minutes.trim() !== "" && whole(form.minutes, 5, 480) ? undefined : t("form.between", { from: 5, to: 480 }), places: whole(form.places, 1, 500) ? undefined : t("form.between", { from: 1, to: 500 }), kept: whole(form.kept, 0, 100) ? undefined : t("form.between", { from: 0, to: 100 }),
    ages: whole(form.age_from, 0, 99) && whole(form.age_to, 0, 99) && !(form.age_from !== "" && form.age_to !== "" && Number(form.age_to) < Number(form.age_from)) && (form.kind !== "kids" || (form.age_from !== "" && form.age_to !== "")) ? undefined : t("kind.agesBad"),
  };
  const id = kind === null ? null : String(kind["id"]);
  const kinds = [...d.house.types.values()];
  // One deleted meanwhile is ticked no longer.
  const ticked = groups.filter((g) => d.groups.some((x) => String(x["id"]) === g));
  const place = placed(form.name.trim(), ticked, kinds.filter((k) => String(k["id"]) !== id), d.packs, d.groups);
  const good = form.name.trim() !== "" && !("why" in place) && rulesGood(rules) && Object.values(bad).every((x) => x === undefined);
  const save = () => p.press(async () => {
    const values: Row = {
      name: form.name.trim(), kind: form.kind, level: form.level.trim() || null, minutes: Number(form.minutes), about: form.about.trim() || null, bring: form.bring.trim() || null, age_from: orNull(form.age_from), age_to: orNull(form.age_to), places: orNull(form.places), kept_for_walk_ins: orNull(form.kept) ?? 0,
      drop_in_id: form.free ? null : form.drop || null, free: form.free, icon: form.icon, ...("why" in place ? {} : place), list_on: form.list, active: form.active, ...ruleValues(rules),
    };
    const saved = kind === null ? await port.create("class_types", { ...values, position: d.house.types.size }) : await port.update("class_types", String(kind["id"]), values);
    for (const x of had) if (!who.has(String(x["instructor_id"]))) await port.remove("class_type_instructors", String(x["id"]));
    for (const id of who) if (!had.some((x) => String(x["instructor_id"]) === id)) await port.create("class_type_instructors", { class_type_id: saved["id"], instructor_id: id });
  }).then((ok) => { if (ok) { tell(t("s.saved")); onClose(); } });
  return (
    <Sheet title={kind === null ? t("kind.add") : <bdi>{str(kind["name"])}</bdi>} onClose={onClose} foot={<><Btn kind="quiet" onClick={onClose}>{t("s.cancel")}</Btn><Btn kind="primary" busy={p.busy} disabled={!good} onClick={() => void save()}>{t("s.save")}</Btn></>}>
      <TextField label={t("s.name")} value={form.name} maxLength={80} required onChange={(e) => set({ name: e.target.value })} />
      <Pair>
        <Select label={t("kind.booked")} hint={t(`kind.${form.kind === "kids" ? "kidsSub" : form.kind === "private" ? "privateSub" : "classSub"}`)} value={form.kind} options={KINDS.map((k) => ({ value: k, label: t(`kind.${k}`) }))} onChange={(k) => set({ kind: k })} />
        <TextField label={t("kind.level")} value={form.level} maxLength={40} onChange={(e) => set({ level: e.target.value })} />
        <TextField label={t("weekly.minutes")} type="number" className="m" min={5} max={480} value={form.minutes} error={bad.minutes} onChange={(e) => set({ minutes: e.target.value })} />
        <TextField label={t("kind.fewer")} type="number" className="m" min={1} max={500} hint={t("kind.fewerHint")} value={form.places} error={bad.places} onChange={(e) => set({ places: e.target.value })} />
        <TextField label={t("kind.ageFrom")} type="number" className="m" min={0} max={99} value={form.age_from} onChange={(e) => set({ age_from: e.target.value })} />
        <TextField label={t("kind.ageTo")} type="number" className="m" min={0} max={99} value={form.age_to} error={bad.ages} onChange={(e) => set({ age_to: e.target.value })} />
      </Pair>
      <TextArea label={t("kind.about")} value={form.about} maxLength={600} onChange={(e) => set({ about: e.target.value })} />
      <TextField label={t("kind.bring")} value={form.bring} maxLength={200} onChange={(e) => set({ bring: e.target.value })} />
      <fieldset className="col" style={{ gap: 8 }}>
        <legend className="lbl" style={{ marginBottom: 6 }}>{t("kind.icon")}</legend>
        <div className="row wrap" style={{ gap: 6 }}>
          {CLASS_ICONS.map((icon) => (
            <label key={icon} className="s-icon" title={t(`kind.icon.${icon}`)}>
              <input type="radio" className="vh" name="kind-icon" checked={form.icon === icon} onChange={() => set({ icon })} />
              <span className="s-icon-face" aria-hidden="true"><Icon name={icon} size={20} /></span>
              <span className="vh">{t(`kind.icon.${icon}`)}</span>
            </label>
          ))}
        </div>
        <p className="tiny">{t("kind.pictureAt")}</p>
      </fieldset>
      <fieldset className="col" style={{ gap: 8 }}>
        <legend className="lbl" style={{ marginBottom: 6 }}>{t("kind.teachers")}</legend>
        {[...d.house.teachers.values()].filter((x) => yes(x["active"]) || who.has(String(x["id"]))).map((x) => { const id = String(x["id"]); return <Check key={id} checked={who.has(id)} onChange={(on) => setWho((now) => { const next = new Set(now); if (on) next.add(id); else next.delete(id); return next; })} label={<bdi>{str(x["name"])}</bdi>} />; })}
      </fieldset>
      <section className="col">
        <h3 className="h3">{t("kind.pays")}</h3>
        <Switch on={form.free} onChange={(free) => set({ free })} label={t("kind.free")} sub={t("kind.freeSub")} />
        <Pair>
          {form.free ? null : <Select label={t("kind.price")} hint={t("dropin.new")} value={form.drop} options={[{ value: "", label: t("kind.notSingle") }, ...d.drops.map((x) => ({ value: String(x["id"]), label: `${str(x["name"]) ?? ""} · ${f.money(num(x["price"]) ?? 0)}` }))]} onChange={(drop) => set({ drop })} />}
          <TextField label={t("kind.keptLabel")} type="number" className="m" min={0} max={100} hint={t("kind.keptHint")} value={form.kept} error={bad.kept} onChange={(e) => set({ kept: e.target.value })} />
        </Pair>
        {d.groups.length === 0 ? null : (
          <fieldset className="col" style={{ gap: 8 }}>
            <legend className="lbl" style={{ marginBottom: 6 }}>{t("kind.groups")}</legend>
            <p className="tiny">{t("kind.groupHint")}</p>
            {d.groups.map((g) => { const key = String(g["id"]); return <Check key={key} checked={groups.includes(key)} onChange={(on) => setGroups((now) => (on ? [...now, key] : now.filter((x) => x !== key)))} label={<bdi>{str(g["name"])}</bdi>} />; })}
            {"why" in place ? <Note tone="t-warn" icon="circle-alert" live>{clashWords(t, place)}</Note> : null}
          </fieldset>
        )}
        <Groups port={port} groups={d.groups} kinds={kinds} packs={d.packs} own={{ id, name: form.name.trim(), groups: ticked }} onMade={(made) => setGroups((now) => [...now, made])} />
      </section>
      <Switch on={form.list} onChange={(list) => set({ list })} label={t("wait.title")} />
      <OwnRules house={d.house} form={rules} onChange={setRules} words={t("rule.kindWins")} />
      <Switch on={form.active} onChange={(active) => set({ active })} label={t("kind.offered")} sub={t("kind.offeredSub")} />
      <Problem error={p.error} />
    </Sheet>
  );
}
