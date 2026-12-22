/** What the studio sells: memberships with every fact a member sees before joining, packs, single classes. The owner changes it; managers and the desk read it. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Btn, Chip, Icon, IconBtn, Mono, Note } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { PriceAnswers } from "../../staff/desk.ts";
import { houseOf, nameIn, type House } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Cols, None, Panel, Pending, Stack, Table } from "../../staff/parts.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { useRead } from "../../staff/read.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { DropInSheet } from "./prices/DropInSheet.tsx";
import { PackSheet } from "./prices/PackSheet.tsx";
import { PlanSheet } from "./prices/PlanSheet.tsx";
import { PriceChange } from "./prices/PriceChange.tsx";

export interface Shelf { house: House; plans: Row[]; planKinds: Row[]; planPlaces: Row[]; packs: Row[]; packPlaces: Row[]; groups: Row[]; drops: Row[] }
const sorted = (rows: Row[], by: string) => [...rows].sort((a, b) => (num(a[by]) ?? 0) - (num(b[by]) ?? 0));

const shelfOf = async (port: StaffPort): Promise<Shelf> => {
  const [house, plans, planKinds, planPlaces, packs, packPlaces, groups, drops] = await Promise.all([
    houseOf(port), port.rows("membership_plans"), port.rows("plan_class_types"), port.rows("plan_locations"), port.rows("pack_products"), port.rows("pack_product_locations"), port.rows("class_groups"), port.rows("drop_ins"),
  ]);
  return { house, plans: sorted(plans, "sort"), planKinds, planPlaces, packs: sorted(packs, "position"), packPlaces, groups: sorted(groups, "position"), drops: sorted(drops, "position") };
};
/** Months a pack lasts, where its days come to whole ones. */
export const monthsOf = (days: number): number | null => { const n = Math.round(days / 30.4375); return n >= 1 && Math.abs(days - n * 30.4375) < 3 ? n : null; };
export const daysOf = (months: number): number => Math.round(months * 30.4375);

type Open = { plan: Row | null } | { pack: Row | null } | { drop: Row | null } | null;

export default function Prices({ port, rest }: ScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const place = useStaff((s) => s.place);
  const read = useRead(() => shelfOf(port), [port]);
  // Asked of each membership concerned: it may take a while, and the prices don't wait for it.
  const asked = useRead(async () => (port.me().role === "owner" ? port.desk.priceChanges() : []), [port]);
  const changes: PriceAnswers[] = asked.status === "ready" ? asked.value : [];
  const [open, setOpen] = useState<Open>(null);
  const d = read.status === "ready" ? read.value : null;
  const change = rest === null ? undefined : changes.find((c) => c.plan === rest);
  if (d !== null && change !== undefined) return <PriceChange port={port} change={change} plan={d.plans.find((p) => String(p["id"]) === change.plan) ?? null} house={d.house} />;
  if (rest !== null && asked.status !== "ready") return <Page title={t("staffnav.prices")}><Pending read={asked} /></Page>;
  if (d === null) return <Page title={t("staffnav.prices")}><Pending read={read} /></Page>;
  const edits = port.me().can("membership_plans", "update");
  const at = (rows: Row[], column: string, id: unknown) => rows.filter((r) => String(r[column]) === String(id)).map((r) => String(r["location_id"]));
  const where = (row: Row, places: string[]) => (yes(row["everywhere"]) ? t("staff.allPlaces") : places.map((x) => nameIn(d.house.places, x)).join(", "));
  const valid = (row: Row, places: string[]) => place === null || yes(row["everywhere"]) || places.includes(place);
  const plans = d.plans.filter((p) => valid(p, at(d.planPlaces, "plan_id", p["id"])));
  const packs = d.packs.filter((p) => valid(p, at(d.packPlaces, "pack_product_id", p["id"])));
  const s = d.house.settings;
  const covers = (p: Row) => (p["covers"] === "chosen" ? d.planKinds.filter((k) => String(k["plan_id"]) === String(p["id"])).map((k) => nameIn(d.house.types, String(k["class_type_id"]))).join(", ") : t("plan.every"));
  const packFor = (p: Row) => (p["covers"] === "item" ? nameIn(d.house.types, String(p["class_type_id"])) : (str(d.groups.find((g) => g["id"] === p["group_id"])?.["name"]) ?? ""));
  const lasts = (days: number) => { const m = monthsOf(days); return m === null ? f.count(days, "day") : f.count(m, "month"); };
  const off = (row: Row) => (yes(row["active"]) ? null : <> <Chip>{t("plan.offSale")}</Chip></>);
  const edit = (row: Row, go: () => void) => (edits ? <IconBtn small kind="quiet" icon="pencil" label={t("s.edit", { name: str(row["name"]) ?? "" })} onClick={go} /> : null);
  const each = (p: Row) => { const n = num(p["period_count"]) ?? 1; return n === 1 ? t(`mship.per.${String(p["period"])}` as MessageKey) : t("plan.every_n", { what: f.count(n, String(p["period"]) as "month") }); };
  return (
    <Page title={t("staffnav.prices")} sub={edits ? undefined : t("plan.readOnly")}>
      <Panel title={t("mship.title")} right={edits ? <Btn small icon="plus" onClick={() => setOpen({ plan: null })}>{t("plan.add")}</Btn> : undefined}>
        {plans.length === 0 ? <p className="sub">{t("plan.none")}</p> : (
          <Table label={t("mship.title")} rows={plans} rowKey={(p) => String(p["id"])} columns={[
            { head: t("plan.one"), main: true, cell: (p) => <><b><bdi>{str(p["name"])}</bdi></b>{off(p)}{yes(p["guardians_only"]) ? <span className="tiny" style={{ display: "block" }}>{t("plan.guardians")}</span> : null}</> },
            { head: t("plan.price"), cell: (p) => <><Mono>{f.money(num(p["price"]) ?? 0)}</Mono> <span className="tiny">{each(p)}</span></> },
            { head: t("plan.joining"), cell: (p) => (num(p["joining_fee"]) === null ? <None /> : <Mono>{f.money(num(p["joining_fee"])!)}</Mono>) },
            { head: t("plan.minimum"), cell: (p) => { const n = num(p["minimum_periods"]); return n === null ? <span className="tiny">{t("mship.noMinimum")}</span> : f.count(n * (num(p["period_count"]) ?? 1), String(p["period"]) as "month"); } },
            { head: t("plan.total"), cell: (p) => (num(p["minimum_periods"]) === null || num(p["minimum_total"]) === null ? <None /> : <Mono>{f.money(num(p["minimum_total"])!)}</Mono>) },
            { head: t("plan.classes"), cell: (p) => <><bdi>{covers(p)}</bdi>{num(p["per_month"]) === null && num(p["per_week"]) === null ? null : <span className="tiny" style={{ display: "block" }}>{num(p["per_month"]) !== null ? rich("plan.perMonth", { n: num(p["per_month"])! }) : rich("plan.perWeek", { n: num(p["per_week"])! })}</span>}</> },
            { head: t("shut.where"), cell: (p) => where(p, at(d.planPlaces, "plan_id", p["id"])) },
            { head: t("plan.pause"), cell: (p) => (yes(p["pause_on"]) ? <Chip tone="t-acc">{t("plan.pauses", { n: num(p["pauses_a_year"]) ?? 1 })}</Chip> : <span className="tiny">{t("s.off")}</span>) },
            { head: "", cell: (p) => edit(p, () => setOpen({ plan: p })) },
          ]} />
        )}
        <p className="tiny">{num(s["vat_rate"]) ? t("price.soldBy", { studio: str(s["studio_name"]) ?? "", rate: num(s["vat_rate"])! }) : t("price.soldByNoTax", { studio: str(s["studio_name"]) ?? "" })}</p>
      </Panel>
      <Cols wide="1.4fr 1fr">
        <Panel title={t("packs.title")} right={edits ? <Btn small icon="plus" onClick={() => setOpen({ pack: null })}>{t("pack.add")}</Btn> : undefined}>
          {!port.addOns().includes("offers") ? <Note tone="t-warn" icon="circle-alert">{t("pack.needsOffers")}</Note> : null}
          {packs.length === 0 ? <p className="sub">{t("pack.none")}</p> : (
            <Table label={t("packs.title")} rows={packs} rowKey={(p) => String(p["id"])} columns={[
              { head: t("way.pack"), main: true, cell: (p) => <><b><bdi>{str(p["name"])}</bdi></b>{off(p)}{yes(p["intro"]) ? <> <Chip tone="t-acc" icon="sparkles">{t("pack.intro")}</Chip></> : null}</> },
              { head: t("plan.price"), figure: true, cell: (p) => f.money(num(p["price"]) ?? 0) },
              { head: t("plan.classes"), cell: (p) => <><Mono>{num(p["classes"])}</Mono> · <bdi>{packFor(p)}</bdi></> },
              { head: t("pack.lasts"), cell: (p) => lasts(num(p["valid_days"]) ?? 0) },
              { head: t("shut.where"), cell: (p) => where(p, at(d.packPlaces, "pack_product_id", p["id"])) },
              { head: "", cell: (p) => edit(p, () => setOpen({ pack: p })) },
            ]} />
          )}
          <p className="tiny">{t("pack.runs")}</p>
        </Panel>
        <Stack>
          {changes.length > 0 ? (
            <Panel title={t("newprice.title")}>
              {changes.map((c) => { const n = (a: string) => c.answers.filter((x) => x.answer === a).length; return (
                <div key={c.plan} className="row" style={{ alignItems: "flex-start" }}>
                  <Icon name="repeat" size={18} style={{ color: "var(--accent)", marginTop: 2 }} />
                  <span className="grow"><b><bdi>{str(d.plans.find((p) => String(p["id"]) === c.plan)?.["name"])}</bdi></b> <Mono>{`${f.money(c.from)} → ${f.money(c.to)}`}</Mono> {rich("weekly.from", { day: f.day(c.on) })}<span className="tiny" style={{ display: "block" }}>{t("newprice.counts", { yes: n("accepted"), open: n("waiting"), kept: n("kept") })}</span></span>
                  <Btn small onClick={() => goStaff("pricelist", c.plan)}>{t("newprice.open")}</Btn>
                </div>
              ); })}
            </Panel>
          ) : null}
          <Panel title={t("dropin.title")} right={edits ? <Btn small icon="plus" onClick={() => setOpen({ drop: null })}>{t("dropin.add")}</Btn> : undefined}>
            <Table label={t("dropin.title")} rows={d.drops} rowKey={(x) => String(x["id"])} columns={[
              { head: t("s.name"), main: true, cell: (x) => <><b><bdi>{str(x["name"])}</bdi></b>{off(x)}{yes(x["desk_only"]) ? <span className="tiny" style={{ display: "block" }}>{t("dropin.desk")}</span> : null}</> },
              { head: t("plan.price"), figure: true, cell: (x) => f.money(num(x["price"]) ?? 0) },
              { head: "", cell: (x) => edit(x, () => setOpen({ drop: x })) },
            ]} />
            <p className="tiny">{t("dropin.atOnce")}</p>
          </Panel>
          <Panel title={t("gift.title")}><p className="sub">{t(port.addOns().includes("offers") ? "gift.sub" : "pack.needsOffers")}</p></Panel>
        </Stack>
      </Cols>
      {open !== null && "plan" in open ? <PlanSheet port={port} d={d} plan={open.plan} onClose={() => setOpen(null)} /> : null}
      {open !== null && "pack" in open ? <PackSheet port={port} d={d} pack={open.pack} onClose={() => setOpen(null)} /> : null}
      {open !== null && "drop" in open ? <DropInSheet port={port} d={d} drop={open.drop} onClose={() => setOpen(null)} /> : null}
    </Page>
  );
}
