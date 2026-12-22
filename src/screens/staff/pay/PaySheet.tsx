/**
 * How one instructor is paid for a class, tried out before it is saved, and whom Earnings pays. A rule several people share
 * is never changed for all of them from one person's page: a change makes this person a rule of their own.
 */
import { useRef, useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Check, IconBtn, Note, Radio, TextField } from "../../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { firstName, setting } from "../../../staff/facts.ts";
import { Choices, Pair, Problem, Select, Switch } from "../../../staff/parts.tsx";
import { payFor, writeGap } from "../../../staff/pay.ts";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";
import type { Team } from "../Instructors.tsx";
import { amountOf } from "../prices/PlanSheet.tsx";
import { stepsOf } from "./RuleWords.tsx";

type Way = "base" | "flat" | "scale";
interface Step { from: string; amount: string }
const fixed = (v: unknown) => (num(v) ?? 0).toFixed(2);
const whole = (v: string, from: number, to: number): number | null => (/^\d+$/.test(v.trim()) && Number(v) >= from && Number(v) <= to ? Number(v) : null);
const FIGURES = ["base", "per_head", "above", "bonus", "bonus_from"] as const;

export function PaySheet({ port, d, teacher, onClose }: { port: StaffPort; d: Team; teacher: Row; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  const id = String(teacher["id"]);
  const name = str(teacher["name"]) ?? "";
  const rule = d.rules.find((r) => String(r["id"]) === idOf(teacher["pay_rule_id"])) ?? null;
  const [way, setWay] = useState<Way | null>(rule === null ? null : rule["basis"] === "scale" ? "scale" : (num(rule["per_head"]) ?? 0) === 0 ? "flat" : "base");
  const [form, setForm] = useState({ base: rule === null ? "" : fixed(rule["base"]), head: rule === null ? "" : fixed(rule["per_head"]), above: String(num(rule?.["above"]) ?? 0), bonusOn: (num(rule?.["bonus"]) ?? 0) > 0, bonus: rule === null ? "" : fixed(rule["bonus"]), from: String(num(rule?.["bonus_from"]) ?? "") });
  const [steps, setSteps] = useState<Step[]>(() => { const had = rule === null ? [] : stepsOf(rule, d.steps); return had.length === 0 ? [{ from: "1", amount: "" }] : had.map((s) => ({ from: String(num(s["from_heads"]) ?? 0), amount: fixed(s["amount"]) })); });
  const [code, setCode] = useState(str(teacher["payee_code"]) ?? "");
  const [flags, setFlags] = useState({ employed: yes(teacher["employed"]), self_billing: yes(teacher["self_billing"]), small_trader: yes(teacher["small_trader"]) });
  const [heads, setHeads] = useState("12");
  const set = (patch: Partial<typeof form>) => setForm((now) => ({ ...now, ...patch }));

  const sum = (v: string) => { const n = amountOf(v); return n === null || Number.isNaN(n) ? null : n; };
  const [base, head, above, bonus, from] = [sum(form.base), sum(form.head), whole(form.above, 0, 500), sum(form.bonus), whole(form.from, 1, 500)];
  const table = steps.map((s) => ({ from: whole(s.from, 0, 500), amount: sum(s.amount) }));
  const stepsGood = table.every((s) => s.from !== null && s.amount !== null) && new Set(table.map((s) => s.from)).size === table.length;
  const good = way === null ? rule === null : way === "scale" ? stepsGood : base !== null && (way === "flat" || (head !== null && above !== null)) && (!form.bonusOn || (bonus !== null && bonus > 0 && from !== null));
  const figures: Row = way === "scale" ? { base: 0, per_head: 0, above: 0, bonus: 0, bonus_from: null } : { base, per_head: way === "flat" ? 0 : head, above: way === "flat" ? 0 : above, bonus: form.bonusOn ? bonus : 0, bonus_from: form.bonusOn ? from : null };
  const tried = whole(heads, 0, 500);
  const pays = way === null || !good || tried === null ? null : payFor({ ...figures, basis: way === "scale" ? "scale" : "base", scale_id: "x" }, table.map((s) => ({ scale_id: "x", from_heads: s.from, amount: s.amount })), tried);
  const waiting = d.missing.filter((c) => c.teacherId === id);
  const payee = d.payees.find((x) => x.code === code.trim());
  const wrote = useRef(0);

  /** The rule this person is paid by from now on: the one there is where the figures are the same, else a changed or a new one. */
  const ruleFor = async (): Promise<string | null> => {
    if (way === null) return null;
    const same = (r: Row) => (way === "scale" ? r["basis"] === "scale" && JSON.stringify(stepsOf(r, d.steps).map((s) => [num(s["from_heads"]), num(s["amount"])])) === JSON.stringify([...table].sort((a, b) => a.from! - b.from!).map((s) => [s.from, s.amount])) : r["basis"] !== "scale" && FIGURES.every((c) => (num(r[c]) ?? 0) === (num(figures[c]) ?? 0)));
    const there = (rule !== null && same(rule) ? rule : undefined) ?? d.rules.find(same);
    if (there !== undefined) return String(there["id"]);
    const alone = rule !== null && d.teachers.filter((x) => String(x["pay_rule_id"]) === String(rule["id"])).length === 1;
    const free = (taken: readonly Row[]) => { const names = new Set(taken.map((r) => str(r["name"]))); let own = name; for (let n = 2; names.has(own); n += 1) own = `${name} ${String(n)}`; return own; };
    let scale: string | null = null;
    if (way === "scale") {
      // A pay table is written new and never changed under classes already paid by it.
      scale = String((await port.create("pay_scales", { name: free(d.scales) }))["id"]);
      for (const s of table) await port.create("pay_steps", { scale_id: scale, from_heads: s.from, amount: s.amount });
    }
    const values: Row = { ...figures, basis: way === "scale" ? "scale" : "base", scale_id: scale };
    return String((alone ? await port.update("pay_rules", String(rule["id"]), values) : await port.create("pay_rules", { ...values, name: free(d.rules) }))["id"]);
  };
  const save = () => p.press(async () => {
    const own = await ruleFor();
    await port.update("instructors", id, { pay_rule_id: own, payee_code: code.trim() || null, ...(payee === undefined ? (code.trim() === "" ? { payee_id: null } : {}) : { payee_id: payee.id }), ...flags });
    // Named now: their classes that settled before anybody could be paid for them are written at once.
    const gap = d.gaps.find((g) => g.teacher["id"] === teacher["id"]);
    wrote.current = payee === undefined || flags.employed || gap === undefined ? 0 : await writeGap(port, { ...gap, linked: true }, payee);
  }).then((ok) => { if (ok) { tell(wrote.current > 0 ? t("gaps.wrote", { n: wrote.current }) : t("s.saved")); onClose(); } });

  return (
    <Sheet title={<>{t("payrule.one")} · <bdi>{name}</bdi></>} onClose={onClose} foot={<><Btn kind="quiet" onClick={onClose}>{t("s.cancel")}</Btn><Btn kind="primary" busy={p.busy} disabled={!good} onClick={() => void save()}>{t("s.save")}</Btn></>}>
      {waiting.length > 0 ? <Note tone="t-warn" icon="triangle-alert">{rich("payrule.waiting", { title: <bdi>{waiting[0]!.title}</bdi>, when: f.when(waiting[0]!.startsAt), n: waiting.length })}</Note> : null}
      <Choices legend={t("payrule.how", { name: firstName(name) })}>
        <Radio name="way" checked={way === "base"} onChange={() => setWay("base")} label={t("payrule.byHead")} />
        <Radio name="way" checked={way === "flat"} onChange={() => setWay("flat")} label={t("payrule.byClass")} />
        <Radio name="way" checked={way === "scale"} onChange={() => setWay("scale")} label={t("payrule.byStep")} />
      </Choices>
      {way === null ? <p className="sub">{t("payrule.none", { name: firstName(name) })}</p> : null}
      {way === "base" || way === "flat" ? (
        <>
          <Pair>
            <TextField label={t(way === "flat" ? "payrule.aClass" : "payrule.base")} className="m" inputMode="decimal" value={form.base} error={form.base !== "" && base === null ? t("form.amount") : undefined} onChange={(e) => set({ base: e.target.value })} />
            {way === "flat" ? null : <TextField label={t("payrule.aHead")} className="m" inputMode="decimal" value={form.head} error={form.head !== "" && head === null ? t("form.amount") : undefined} onChange={(e) => set({ head: e.target.value })} />}
            {way === "flat" ? null : <TextField label={t("payrule.aboveN")} type="number" min={0} max={500} className="m" hint={t("payrule.aboveHint")} value={form.above} error={above === null ? t("form.between", { from: 0, to: 500 }) : undefined} onChange={(e) => set({ above: e.target.value })} />}
          </Pair>
          <Switch on={form.bonusOn} onChange={(bonusOn) => set({ bonusOn })} label={t("payrule.bonusOn")} />
          {form.bonusOn ? (
            <Pair>
              <TextField label={t("payrule.bonusSum")} className="m" inputMode="decimal" value={form.bonus} error={form.bonus !== "" && !(bonus !== null && bonus > 0) ? t("form.amount") : undefined} onChange={(e) => set({ bonus: e.target.value })} />
              <TextField label={t("payrule.bonusFrom")} type="number" min={1} max={500} className="m" value={form.from} error={form.from !== "" && from === null ? t("form.between", { from: 1, to: 500 }) : undefined} onChange={(e) => set({ from: e.target.value })} />
            </Pair>
          ) : null}
        </>
      ) : null}
      {way === "scale" ? (
        <fieldset className="col" style={{ gap: 10 }}>
          <legend className="lbl" style={{ marginBottom: 6 }}>{t("payrule.steps")}</legend>
          {steps.map((s, i) => (
            <div key={i} className="row" style={{ alignItems: "flex-end" }}>
              <TextField label={t("payrule.stepFrom")} type="number" min={0} max={500} className="m" value={s.from} onChange={(e) => setSteps((now) => now.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} />
              <TextField label={t("payrule.stepPays")} className="m" inputMode="decimal" value={s.amount} onChange={(e) => setSteps((now) => now.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
              <IconBtn small kind="quiet" icon="trash-2" label={t("payrule.stepRemove", { n: i + 1 })} disabled={steps.length === 1} onClick={() => setSteps((now) => now.filter((_, j) => j !== i))} />
            </div>
          ))}
          <div><Btn small icon="plus" onClick={() => setSteps((now) => [...now, { from: "", amount: "" }])}>{t("payrule.stepAdd")}</Btn></div>
          <p className="tiny">{t("payrule.below")}</p>
        </fieldset>
      ) : null}
      {way !== null ? (
        <div className="s-quote col" style={{ gap: 8 }}>
          <TextField label={t("payrule.try")} type="number" min={0} max={500} className="m" value={heads} onChange={(e) => setHeads(e.target.value)} />
          <p className="h3" role="status">{pays === null || tried === null ? "–" : rich("pay.peopleTo", { n: tried, amount: f.money(pays) })}</p>
        </div>
      ) : null}
      <section className="col">
        <h3 className="h3">{t("payrule.payee")}</h3>
        <Check checked={flags.employed} onChange={(employed) => setFlags((now) => ({ ...now, employed }))} label={t("payrule.employed")} sub={t("payrule.employedSub")} />
        {flags.employed ? null : (
          <>
            {d.payees.length > 0 ? <Select label={t("payrule.code")} hint={t("payrule.codeHint")} value={code} options={[{ value: "", label: t("s.nothing") }, ...(payee === undefined && code !== "" ? [{ value: code, label: code }] : []), ...d.payees.map((x) => ({ value: x.code, label: `${x.code} · ${x.name}` }))]} onChange={setCode} /> : <TextField label={t("payrule.code")} hint={t("payrule.codeHint")} className="m" maxLength={40} value={code} onChange={(e) => setCode(e.target.value)} />}
            <Check checked={flags.self_billing} onChange={(v) => setFlags((now) => ({ ...now, self_billing: v }))} label={t("payrule.selfBilling")} sub={t("payrule.selfBillingSub")} />
            <Check checked={flags.small_trader} onChange={(v) => setFlags((now) => ({ ...now, small_trader: v }))} label={t("payrule.small")} sub={t("payrule.smallSub")} />
          </>
        )}
      </section>
      <p className="tiny">{t("payrule.when", { hours: setting(d.house, "settle_hours") })}</p>
      <Problem error={p.error} />
    </Sheet>
  );
}
