/** Who said yes to a new price, who has not answered, and who keeps the old one. Silence keeps the old price. */
import { useState } from "react";

import { Btn, Chip, Mono, Note } from "../../../components/ui.tsx";
import { str, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { PriceAnswers } from "../../../staff/desk.ts";
import { nameIn, rowsFor, todayOf, type House } from "../../../staff/facts.ts";
import { Page } from "../../../staff/Frame.tsx";
import { Kpi, Kpis, Panel, Pending, Person, Table, Tabs } from "../../../staff/parts.tsx";
import { membershipOf } from "../../../staff/people.ts";
import type { StaffPort } from "../../../staff/port.ts";
import { useRead } from "../../../staff/read.ts";
import { goStaff } from "../../../staff/state.ts";

const ANSWERS = ["waiting", "accepted", "kept"] as const;
export function PriceChange({ port, change: c, plan, house }: { port: StaffPort; change: PriceAnswers; plan: Row | null; house: House }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [tab, setTab] = useState<(typeof ANSWERS)[number]>("waiting");
  const read = useRead(async () => {
    const [people, members] = await Promise.all([rowsFor(port, "people", "id", c.answers.map((a) => a.person)), rowsFor(port, "memberships", "id", c.answers.map((a) => a.member))]);
    return { people: new Map(people.map((p) => [String(p["id"]), p])), members: new Map(members.map((m) => [String(m["id"]), membershipOf(m, new Map(plan === null ? [] : [[String(plan["id"]), plan]]), f.dayOf)])) };
  }, [port, c]);
  const d = read.status === "ready" ? read.value : null;
  const of = (a: string) => c.answers.filter((x) => x.answer === a);
  const today = todayOf(port);
  return (
    <Page title={<>{t("newprice.one")} · <bdi>{str(plan?.["name"])}</bdi></>} sub={<><Mono>{`${f.money(c.from)} → ${f.money(c.to)}`}</Mono> {rich("weekly.from", { day: f.day(c.on) })} · {rich("newprice.askedAt", { when: f.when(c.askedAt) })}</>} actions={<Btn small icon="chevron-left" onClick={() => goStaff("pricelist")}>{t("staffnav.prices")}</Btn>}>
      <Kpis>{(["accepted", "waiting", "kept"] as const).map((a) => <Kpi key={a} label={t(`newprice.${a}`)} value={of(a).length} />)}</Kpis>
      <Note>{rich("newprice.keep", { from: f.money(c.from) })}</Note>
      <Panel>
        <Tabs label={t("newprice.answers")} value={tab} onChange={setTab} tabs={ANSWERS.map((a) => ({ key: a, label: `${t(`newprice.${a}`)} (${String(of(a).length)})` }))} />
        <Pending read={read} />
        {d === null ? null : of(tab).length === 0 ? <p className="sub">{t("people.none")}</p> : (
          <Table label={t("newprice.answers")} rows={of(tab)} rowKey={(a) => a.member} columns={[
            { head: t("s.name"), main: true, cell: (a) => <Person id={a.person} name={str(d.people.get(a.person)?.["name"]) ?? ""} /> },
            { head: t("people.home"), cell: (a) => nameIn(house.places, str(d.people.get(a.person)?.["home_location_id"])) },
            { head: t("newprice.answer"), cell: (a) => (a.answer === "accepted" ? <Chip tone="t-pos">{t("newprice.accepted")}</Chip> : a.answer === "waiting" ? <Chip tone="t-warn">{t("newprice.noAnswer")}</Chip> : <Chip>{rich("newprice.keeps", { amount: f.money(c.from) })}</Chip>) },
            ...(tab !== "kept" ? [] : [{ head: "", cell: (a: PriceAnswers["answers"][number]) => { const m = d.members.get(a.member); return m?.minimumEnds != null && m.minimumEnds >= today ? <span className="tiny">{rich("mship.minimum", { day: f.date(m.minimumEnds) })}</span> : <Btn small onClick={() => goStaff("member", a.person)}>{t("newprice.toRecord")}</Btn>; } }]),
          ]} />
        )}
        <p className="tiny">{rich("newprice.silence", { to: f.money(c.to) })}</p>
      </Panel>
    </Page>
  );
}
