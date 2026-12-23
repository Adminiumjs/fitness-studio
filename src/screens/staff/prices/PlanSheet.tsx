/** One membership plan, with what members see before they join drawn as it is typed, and its country's law asked before it is saved. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Check, Mono, Note, TextField } from "../../../components/ui.tsx";
import { num, str, yes, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { kindsIn } from "../../../staff/groups.ts";
import { Ask, Pair, Problem, Select, Switch } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell, useStaff } from "../../../staff/state.ts";
import { Groups } from "../places/Groups.tsx";
import type { Shelf } from "../Prices.tsx";
import { planProblem } from "./rules.ts";

/** An amount as somebody types it, comma or point; null for empty, NaN for nonsense. */
export const amountOf = (v: string): number | null => (v.trim() === "" ? null : /^\d+([.,]\d{1,2})?$/.test(v.trim()) ? Number(v.trim().replace(",", ".")) : Number.NaN);
const wholeOf = (v: string): number | null => (v.trim() === "" ? null : Number.isInteger(Number(v)) ? Number(v) : Number.NaN);
const fixed = (v: unknown) => (num(v) === null ? "" : num(v)!.toFixed(2));
const plain = (v: unknown) => (num(v) === null ? "" : String(num(v)));

export function PlanSheet({ port, d, plan, onClose }: { port: StaffPort; d: Shelf; plan: Row | null; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const places = useStaff((s) => s.places);
  const p = usePress();
  const [asking, setAsking] = useState(false);
  const [form, setForm] = useState({
    name: str(plan?.["name"]) ?? "", about: str(plan?.["description"]) ?? "", price: fixed(plan?.["price"]), joining: fixed(plan?.["joining_fee"]), period: str(plan?.["period"]) ?? "month", every: plain(plan?.["period_count"]) || "1", minimum: plain(plan?.["minimum_periods"]), ends: plain(plan?.["max_periods"]),
    limit: num(plan?.["per_month"]) !== null ? "month" : num(plan?.["per_week"]) !== null ? "week" : "none", count: plain(plan?.["per_month"] ?? plan?.["per_week"]), covers: str(plan?.["covers"]) ?? "all", everywhere: plan === null || yes(plan["everywhere"]), kids: yes(plan?.["guardians_only"]), active: plan === null || yes(plan["active"]),
    pause: yes(plan?.["pause_on"]), aYear: plain(plan?.["pauses_a_year"]) || "1", least: plain(plan?.["pause_min_periods"]) || "1", most: plain(plan?.["pause_max_periods"]) || "1", notice: plain(plan?.["pause_notice_days"]), fee: fixed(plan?.["pause_fee"]), moves: yes(plan?.["pause_moves_term"]),
  });
  const hadKinds = d.planKinds.filter((k) => plan !== null && String(k["plan_id"]) === String(plan["id"]));
  const hadPlaces = d.planPlaces.filter((k) => plan !== null && String(k["plan_id"]) === String(plan["id"]));
  const [kinds, setKinds] = useState(() => new Set(hadKinds.map((k) => String(k["class_type_id"]))));
  const [at, setAt] = useState(() => new Set(hadPlaces.map((k) => String(k["location_id"]))));
  const set = (patch: Partial<typeof form>) => setForm((now) => ({ ...now, ...patch }));
  const flip = (from: Set<string>, id: string, on: boolean) => { const next = new Set(from); if (on) next.add(id); else next.delete(id); return next; };
  const [price, joining, fee] = [amountOf(form.price), amountOf(form.joining), amountOf(form.fee)];
  const [every, minimum, ends, count] = [wholeOf(form.every) ?? 1, wholeOf(form.minimum), wholeOf(form.ends), wholeOf(form.count)];
  const [aYear, least, most, notice] = [wholeOf(form.aYear), wholeOf(form.least), wholeOf(form.most), wholeOf(form.notice)];
  const between = (v: number | null, from: number, to: number, empty = true) => (v === null ? !empty : !(v >= from && v <= to)) ? t("form.between", { from, to }) : undefined;
  const money = (v: number | null, least_: number, empty: boolean) => (v === null ? !empty : !(v >= least_)) ? t("form.amount") : undefined;
  const wrong = {
    price: money(price, 1, false), joining: money(joining, 0.01, true), every: between(every, 1, 12, false), minimum: between(minimum, 1, 60), ends: between(ends, 1, 120), count: form.limit === "none" ? undefined : between(count, 1, 400, false),
    aYear: form.pause ? between(aYear, 1, 12, false) : undefined, least: form.pause ? between(least, 1, 12, false) : undefined, most: form.pause ? (between(most, 1, 12, false) ?? ((most ?? 0) < (least ?? 0) ? t("plan.mostLeast") : undefined)) : undefined, notice: form.pause ? between(notice, 0, 90) : undefined, fee: form.pause ? money(fee, 0.01, true) : undefined,
  };
  const problem = Object.values(wrong).some((x) => x !== undefined) ? null : planProblem({ profile: str(d.house.settings["legal_profile"]) ?? "other", period: form.period, every, minimum, ends });
  const good = form.name.trim() !== "" && Object.values(wrong).every((x) => x === undefined) && problem === null && (form.covers === "all" || kinds.size > 0) && (form.everywhere || at.size > 0);
  const total = minimum === null || price === null ? null : price * minimum + (joining ?? 0);
  const unit = form.period as "month";
  const save = () => p.press(async () => {
    const values: Row = {
      name: form.name.trim(), description: form.about.trim() || null, price, joining_fee: joining, period: form.period, period_count: every, minimum_periods: minimum, max_periods: ends, per_month: form.limit === "month" ? count : null, per_week: form.limit === "week" ? count : null, covers: form.covers, everywhere: form.everywhere, guardians_only: form.kids, active: form.active,
      pause_on: form.pause, pauses_a_year: form.pause ? aYear : null, pause_min_periods: form.pause ? least : null, pause_max_periods: form.pause ? most : null, pause_notice_days: form.pause ? notice : null, pause_fee: form.pause ? fee : null, pause_moves_term: form.pause && form.moves,
    };
    const id = String((plan === null ? await port.create("membership_plans", { ...values, sort: d.plans.length }) : await port.update("membership_plans", String(plan["id"]), values))["id"]);
    const wantKinds = form.covers === "chosen" ? kinds : new Set<string>();
    const wantPlaces = form.everywhere ? new Set<string>() : at;
    for (const k of hadKinds) if (!wantKinds.has(String(k["class_type_id"]))) await port.remove("plan_class_types", String(k["id"]));
    for (const k of wantKinds) if (!hadKinds.some((x) => String(x["class_type_id"]) === k)) await port.create("plan_class_types", { plan_id: id, class_type_id: k });
    for (const k of hadPlaces) if (!wantPlaces.has(String(k["location_id"]))) await port.remove("plan_locations", String(k["id"]));
    for (const k of wantPlaces) if (!hadPlaces.some((x) => String(x["location_id"]) === k)) await port.create("plan_locations", { plan_id: id, location_id: k });
  }).then((ok) => {
    if (!ok) return;
    tell(t("s.saved"));
    // A new price is for whoever joins from now on: those already in are asked, each by themself.
    if (plan !== null && price !== num(plan["price"])) setAsking(true);
    else onClose();
  });
  if (asking && plan !== null) return <AskMembers port={port} plan={plan} to={price ?? 0} onClose={onClose} />;
  return (
    <Sheet title={plan === null ? t("plan.add") : <bdi>{str(plan["name"])}</bdi>} onClose={onClose} foot={<><Btn kind="quiet" onClick={onClose}>{t("s.cancel")}</Btn><Btn kind="primary" busy={p.busy} disabled={!good} onClick={() => void save()}>{t("s.save")}</Btn></>}>
      <TextField label={t("s.name")} value={form.name} maxLength={80} required onChange={(e) => set({ name: e.target.value })} />
      <TextField label={t("plan.about")} value={form.about} maxLength={300} onChange={(e) => set({ about: e.target.value })} />
      <Pair>
        <TextField label={t("plan.priceTax")} className="m" inputMode="decimal" value={form.price} error={form.price === "" ? undefined : wrong.price} onChange={(e) => set({ price: e.target.value })} />
        <TextField label={t("plan.joining")} className="m" inputMode="decimal" value={form.joining} error={wrong.joining} onChange={(e) => set({ joining: e.target.value })} />
        <TextField label={t("plan.everyLabel")} type="number" min={1} max={12} className="m" value={form.every} error={wrong.every} onChange={(e) => set({ every: e.target.value })} />
        <Select label={t("plan.unit")} value={form.period} options={(["day", "week", "month", "year"] as const).map((u) => ({ value: u, label: t(`unit.${u}`) }))} onChange={(period) => set({ period })} />
        <TextField label={t("plan.minimumLabel")} type="number" min={1} max={60} className="m" hint={t("plan.minimumHint")} value={form.minimum} error={wrong.minimum} onChange={(e) => set({ minimum: e.target.value })} />
        <TextField label={t("plan.endsLabel")} type="number" min={1} max={120} className="m" hint={t("plan.endsHint")} value={form.ends} error={wrong.ends} onChange={(e) => set({ ends: e.target.value })} />
      </Pair>
      {problem === "long" ? <Note tone="t-danger" icon="circle-alert" live>{t("plan.long")}</Note> : problem === "yearly" ? <Note tone="t-danger" icon="circle-alert" live>{rich("plan.yearly")}</Note> : null}
      {price !== null && Number.isFinite(price) && Object.values(wrong).every((x) => x === undefined) ? (
        <div className="s-quote"><span className="tiny">{t("plan.seen")}</span><br /><b>{every === 1 ? <><Mono>{f.money(price)}</Mono> {t(`mship.per.${unit}`)}</> : rich("plan.seenPrice", { amount: f.money(price), each: <span>{f.count(every, unit)}</span> })}{joining === null ? null : <> · {rich("plan.seenJoining", { amount: f.money(joining) })}</>}{minimum === null || total === null ? null : <> · {f.count(minimum * every, unit)} · {rich("plan.seenTotal", { amount: f.money(total) })}</>}</b></div>
      ) : null}
      <section className="col">
        <h3 className="h3">{t("plan.covers")}</h3>
        <Select label={t("plan.classes")} value={form.covers} options={[{ value: "all", label: t("plan.every") }, { value: "chosen", label: t("plan.chosen") }]} onChange={(covers) => set({ covers })} />
        {form.covers === "chosen" ? (
          <div className="row wrap" style={{ gap: 6 }}>
            {d.groups.map((g) => ({ g, all: kindsIn(d.house.types.values(), String(g["id"])).map((k) => String(k["id"])) })).filter(({ all }) => all.length > 0).map(({ g, all }) => <Btn key={String(g["id"])} small icon="plus" onClick={() => setKinds((s) => new Set([...s, ...all]))}>{t("group.allOf", { name: str(g["name"]) ?? "" })}</Btn>)}
          </div>
        ) : null}
        {form.covers === "chosen" ? [...d.house.types.values()].map((k) => { const id = String(k["id"]); return <Check key={id} checked={kinds.has(id)} onChange={(on) => setKinds((s) => flip(s, id, on))} label={<bdi>{str(k["name"])}</bdi>} />; }) : null}
        {form.covers === "chosen" ? <Groups port={port} groups={d.groups} kinds={[...d.house.types.values()]} packs={d.packs} onMade={plan === null ? (_, classes) => setKinds((now) => new Set([...now, ...classes])) : undefined} /> : null}
        <Pair>
          <Select label={t("plan.limit")} value={form.limit} options={[{ value: "none", label: t("plan.noLimit") }, { value: "month", label: t("plan.aMonth") }, { value: "week", label: t("plan.aWeek") }]} onChange={(limit) => set({ limit })} />
          {form.limit === "none" ? null : <TextField label={t("plan.howMany")} type="number" min={1} max={400} className="m" hint={form.limit === "month" ? t("plan.ownMonth") : undefined} value={form.count} error={form.count === "" ? undefined : wrong.count} onChange={(e) => set({ count: e.target.value })} />}
        </Pair>
        <Switch on={form.everywhere} onChange={(everywhere) => set({ everywhere })} label={t("plan.everywhere")} />
        {form.everywhere ? null : places.map((x) => <Check key={x.id} checked={at.has(x.id)} onChange={(on) => setAt((s) => flip(s, x.id, on))} label={x.name} />)}
        <Switch on={form.kids} onChange={(kids) => set({ kids })} label={t("plan.kids")} sub={t("plan.kidsSub")} />
      </section>
      <section className="col">
        <h3 className="h3">{t("plan.pause")}</h3>
        <Switch on={form.pause} onChange={(pause) => set({ pause })} label={t("plan.pauseOn")} sub={t("plan.pauseSub")} />
        {form.pause ? (
          <>
            <Pair>
              <TextField label={t("plan.aYear")} type="number" min={1} max={12} className="m" value={form.aYear} error={wrong.aYear} onChange={(e) => set({ aYear: e.target.value })} />
              <TextField label={t("plan.notice")} type="number" min={0} max={90} className="m" value={form.notice} error={wrong.notice} onChange={(e) => set({ notice: e.target.value })} />
              <TextField label={t("plan.least")} type="number" min={1} max={12} className="m" value={form.least} error={wrong.least} onChange={(e) => set({ least: e.target.value })} />
              <TextField label={t("plan.most")} type="number" min={1} max={12} className="m" value={form.most} error={wrong.most} onChange={(e) => set({ most: e.target.value })} />
              <TextField label={t("plan.pauseFee")} className="m" inputMode="decimal" hint={t("plan.pauseFeeHint")} value={form.fee} error={wrong.fee} onChange={(e) => set({ fee: e.target.value })} />
            </Pair>
            <Switch on={form.moves} onChange={(moves) => set({ moves })} label={t("plan.moves")} sub={t(form.moves ? "plan.movesOn" : "plan.movesOff")} />
          </>
        ) : null}
      </section>
      <Switch on={form.active} onChange={(active) => set({ active })} label={t("plan.onSale")} sub={t("plan.onSaleSub")} />
      <Problem error={p.error} />
    </Sheet>
  );
}

/** The members already on a plan whose price changed: each is asked through Adminium, which knows whose yes is needed. */
function AskMembers({ port, plan, to, onClose }: { port: StaffPort; plan: Row; to: number; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  const [done, setDone] = useState(0);
  const [of, setOf] = useState<number | null>(null);
  const go = () => p.press(async () => {
    const rows = await port.rows("memberships", { where: [{ column: "plan_id", op: "eq", value: plan["id"] }, { column: "status", op: "eq", value: "active" }] });
    setOf(rows.length);
    for (const [i, m] of rows.entries()) {
      const panel = await port.desk.panel(String(m["id"]));
      if (panel !== null) await port.desk.act(panel.id, { action: "move-price" });
      setDone(i + 1);
    }
  }).then((ok) => { if (ok) { tell(t("newprice.asked")); onClose(); } });
  return (
    <Ask title={t("newprice.askTitle")} yes={t("newprice.askDo")} no={t("newprice.askNo")} busy={p.busy} error={p.error} onNo={onClose} onYes={() => void go()}>
      <p>{rich("newprice.askSub", { plan: <b><bdi>{str(plan["name"])}</bdi></b>, from: f.money(num(plan["price"]) ?? 0), to: f.money(to) })}</p>
      <p className="sub">{t("newprice.askLaw")}</p>
      {of === null ? null : <p className="tiny" role="status">{t("off.progress", { n: done, of })}</p>}
    </Ask>
  );
}
