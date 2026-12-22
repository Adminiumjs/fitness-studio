/**
 * Who teaches and what they are paid. The owner sets the rules and sees every figure; a manager sees who teaches at their
 * locations and the pay lines of classes there, never a rule or whom it is paid to. The money itself is Earnings'.
 */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Avatar, Btn, Chip, IconBtn, Mono, Note } from "../../components/ui.tsx";
import { idOf, str, yes, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { firstName, houseOf, klassOf, nameIn, setting, todayOf, type House, type Klass } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Done, Link, None, Panel, Pending, Table, Tabs } from "../../staff/parts.tsx";
import { classesOf, hasEarnings, lastMonth, linesSince, payeesOf, payGaps, payoutsOf, statementsOf, type Payee, type PayGap, type PayLine, type Payout, type Statement } from "../../staff/pay.ts";
import type { StaffPort } from "../../staff/port.ts";
import { useRead } from "../../staff/read.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { Gaps } from "./pay/Gaps.tsx";
import { InstructorSheet } from "./pay/InstructorSheet.tsx";
import { PaySheet } from "./pay/PaySheet.tsx";
import { RuleWords } from "./pay/RuleWords.tsx";

export interface Team {
  house: House;
  teachers: Row[];
  /** What each may teach, and where: the second is the owner's to read. */
  teach: Row[];
  where: Row[];
  rules: Row[];
  scales: Row[];
  steps: Row[];
  payees: Payee[];
  /** Who Earnings lacks, and the settled classes it has no line of: the owner's to put right. */
  gaps: PayGap[];
  /** Coming classes with nothing to pay by. */
  missing: Klass[];
  /** Whoever has a coming class or a weekly one at a location: how a manager's list is told. */
  at: Map<string, Set<string>>;
}
const TABS = ["people", "lines", "statements"] as const;
type Tab = (typeof TABS)[number];

async function teamOf(port: StaffPort): Promise<Team> {
  const can = (t: string) => port.me().can(t, "read");
  const none: Row[] = [];
  const [house, teach, where, rules, scales, steps, payees, slots, coming, gaps] = await Promise.all([
    houseOf(port), port.rows("class_type_instructors"), can("instructor_locations") ? port.rows("instructor_locations") : none, can("pay_rules") ? port.rows("pay_rules") : none, can("pay_scales") ? port.rows("pay_scales") : none, can("pay_steps") ? port.rows("pay_steps") : none, payeesOf(port),
    port.rows("timetable_slots"), port.rows("sessions", { where: [{ column: "starts_at", op: "gte", value: new Date(port.now()).toISOString() }, { column: "state", op: "eq", value: "planned" }] }),
    payGaps(port, lastMonth(port)),
  ]);
  const at = new Map<string, Set<string>>();
  const seen = (who: unknown, place: unknown) => { if (idOf(who) !== null) at.set(String(who), (at.get(String(who)) ?? new Set()).add(String(place))); };
  for (const r of where) seen(r["instructor_id"], r["location_id"]);
  if (where.length === 0) for (const r of [...slots, ...coming]) seen(r["instructor_id"], r["location_id"]);
  return { house, teachers: [...house.teachers.values()], teach, where, rules, scales, steps, payees, gaps, at, missing: coming.map(klassOf).filter((c) => c.payMissing).sort((a, b) => a.startsAt.localeCompare(b.startsAt)) };
}

export default function Instructors({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const owner = port.me().role === "owner";
  const read = useRead(() => teamOf(port), [port]);
  const [open, setOpen] = useState<{ pay: Row } | { who: Row | null } | null>(null);
  const d = read.status === "ready" ? read.value : null;
  const tabs = TABS.filter((x) => x === "people" || (hasEarnings(port) && (x === "lines" || port.me().can("earnings/statements", "read"))));
  const tab: Tab = tabs.find((x) => x === rest) ?? "people";
  return (
    <Page title={t(owner ? "teacher.title" : "staffnav.instructors")} actions={owner && d !== null ? <Btn small kind="primary" icon="user-plus" onClick={() => setOpen({ who: null })}>{t("teacher.add")}</Btn> : undefined}>
      {tabs.length > 1 ? <Tabs label={t("teacher.title")} value={tab} onChange={(x) => goStaff("instructors", x === "people" ? null : x)} tabs={tabs.map((x) => ({ key: x, label: t(`teacher.tab.${x}`) }))} /> : null}
      <Pending read={read} />
      {d === null || tab === "statements" ? null : <Gaps port={port} gaps={d.gaps} onPay={(pay) => setOpen({ pay })} />}
      {d === null ? null : tab === "people" ? <People port={port} d={d} onPay={(pay) => setOpen({ pay })} onEdit={(who) => setOpen({ who })} /> : tab === "lines" ? <Lines port={port} d={d} /> : <Statements port={port} d={d} />}
      {open !== null && d !== null ? "pay" in open ? <PaySheet port={port} d={d} teacher={open.pay} onClose={() => setOpen(null)} /> : <InstructorSheet port={port} d={d} teacher={open.who} onClose={() => setOpen(null)} /> : null}
    </Page>
  );
}

function People({ port, d, onPay, onEdit }: { port: StaffPort; d: Team; onPay: (teacher: Row) => void; onEdit: (teacher: Row) => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const place = useStaff((s) => s.place);
  const owner = port.me().role === "owner";
  const shown = d.teachers.filter((x) => (yes(x["active"]) || owner) && (owner && place === null ? true : place === null ? d.at.has(String(x["id"])) : d.at.get(String(x["id"]))?.has(place) === true));
  const paid = (x: Row) => yes(x["employed"]) || idOf(x["pay_rule_id"]) !== null;
  const lacks = owner ? d.teachers.filter((x) => yes(x["active"]) && !paid(x)) : [];
  // Made while there was no rule: an Adminium without the timetable's word pays a class by what it was made with.
  const late = owner && !port.desk.open("preview") ? d.missing.filter((c) => c.teacherId !== null && paid(d.house.teachers.get(c.teacherId) ?? {})) : [];
  const teaches = (x: Row) => d.teach.filter((r) => String(r["instructor_id"]) === String(x["id"])).map((r) => nameIn(d.house.types, String(r["class_type_id"]))).filter((n) => n !== "").join(", ");
  return (
    <>
      {lacks.map((x) => {
        const mine = d.missing.filter((c) => c.teacherId === String(x["id"]));
        return (
          <Note key={String(x["id"])} tone="t-warn" icon="triangle-alert">
            <b>{t("payrule.missing", { name: str(x["name"]) ?? "" })}</b> {mine.length === 0 ? null : rich("payrule.missingSub", { n: mine.length, title: <bdi>{mine[0]!.title}</bdi>, when: f.when(mine[0]!.startsAt) })}{" "}
            <Btn small onClick={() => onPay(x)}>{t("payrule.set", { name: firstName(str(x["name"]) ?? "") })}</Btn>
          </Note>
        );
      })}
      {late.length > 0 ? <Note tone="t-warn" icon="circle-alert">{rich("payrule.late", { n: late.length, title: <bdi>{late[0]!.title}</bdi>, when: f.when(late[0]!.startsAt) })}</Note> : null}
      <Panel title={t("staffnav.instructors")}>
        <Table label={t("staffnav.instructors")} rows={shown} rowKey={(x) => String(x["id"])} columns={[
          { head: t("s.instructor"), main: true, cell: (x) => <span className="row" style={{ gap: 8 }}><Avatar name={str(x["name"]) ?? ""} size={26} /><b><bdi>{str(x["name"])}</bdi></b>{yes(x["active"]) ? null : <Chip>{t("teacher.gone")}</Chip>}</span> },
          { head: t("teacher.teaches"), cell: (x) => (teaches(x) === "" ? <None /> : <bdi>{teaches(x)}</bdi>) },
          ...(owner ? [
            { head: t("shut.where"), cell: (x: Row) => [...(d.at.get(String(x["id"])) ?? [])].map((p) => nameIn(d.house.places, p)).join(", ") || <None /> },
            { head: t("payrule.one"), cell: (x: Row) => {
              const rule = d.rules.find((r) => String(r["id"]) === idOf(x["pay_rule_id"]));
              return <>{rule === undefined ? (yes(x["employed"]) ? null : <Chip tone="t-warn" icon="triangle-alert">{t("pay.noRule")}</Chip>) : <RuleWords rule={rule} steps={d.steps} />}{yes(x["employed"]) ? <span className="tiny" style={{ display: "block" }}>{t("payrule.payroll")}</span> : null}</>;
            } },
            { head: t("payrule.payee"), cell: (x: Row) => (str(x["payee_code"]) === null ? <None /> : <><Mono>{str(x["payee_code"])}</Mono>{yes(x["small_trader"]) ? <span className="tiny" style={{ display: "block" }}>{t("payrule.smallWord")}</span> : null}</>) },
            { head: t("teacher.factor"), cell: (x: Row) => (yes(x["second_factor"]) ? <Done>{t("teacher.factorSet")}</Done> : <Chip tone="t-warn">{t("teacher.factorNot")}</Chip>) },
            { head: "", cell: (x: Row) => <span className="row" style={{ gap: 4 }}><Btn small onClick={() => onPay(x)} aria-label={t("payrule.payOf", { name: str(x["name"]) ?? "" })}>{t("payrule.pay")}</Btn><IconBtn small kind="quiet" icon="pencil" label={t("s.edit", { name: str(x["name"]) ?? "" })} onClick={() => onEdit(x)} /></span> },
          ] : []),
        ]} />
        <p className="tiny">{t(owner ? "teacher.whoReads" : "teacher.ownerOnly")}</p>
      </Panel>
    </>
  );
}

const PAGE = 15;
function Lines({ port, d }: { port: StaffPort; d: Team }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const place = useStaff((s) => s.place);
  const owner = port.me().role === "owner";
  const [all, setAll] = useState(false);
  const month = `${todayOf(port).slice(0, 7)}-01`;
  const before = lastMonth(port);
  const read = useRead(async () => { const lines = await linesSince(port, before); return { lines, classes: await classesOf(port, lines) }; }, [port, before]);
  if (read.status !== "ready") return <Pending read={read} />;
  const { lines, classes } = read.value;
  const klass = (l: PayLine) => { const row = l.session === null ? undefined : classes.get(l.session); return row === undefined ? null : klassOf(row); };
  // Earnings knows a payee, not a location: a line is a manager's to see only through a class of theirs.
  const mine = lines.filter((l) => { const c = klass(l); return c === null ? owner && place === null : place === null || c.placeId === place; });
  // Earnings keeps the day alone, by the server's clock: a class still here says when it was.
  const when = (l: PayLine) => { const c = klass(l); return c === null ? f.day(l.on) : f.when(c.startsAt); };
  const now = mine.filter((l) => l.kind === "class" && f.dayOf(klass(l)?.startsAt ?? l.on) >= month);
  const fixes = mine.filter((l) => l.kind === "correction");
  const who = (l: PayLine) => nameIn(d.house.teachers, klass(l)?.teacherId ?? null) || (str(d.teachers.find((x) => idOf(x["payee_id"]) === l.payee)?.["name"]) ?? "");
  const shown = all ? now : now.slice(0, PAGE);
  return (
    <>
      <Panel title={t("lines.month")} right={<Chip>{t("lines.n", { n: now.length })} · <Mono>{f.money(now.reduce((n, l) => n + l.amount, 0))}</Mono></Chip>}>
        {now.length === 0 ? <p className="sub">{t("lines.none")}</p> : (
          <Table label={t("lines.month")} rows={shown} rowKey={(l) => l.id} columns={[
            { head: t("s.class"), main: true, cell: (l) => <>{l.session !== null && classes.has(l.session) ? <Link view="session" rest={l.session} className="s-plain"><bdi>{l.title}</bdi></Link> : <bdi>{l.title}</bdi>} <Mono>{when(l)}</Mono></> },
            { head: t("s.instructor"), cell: (l) => <bdi>{who(l)}</bdi> },
            { head: t("s.location"), cell: (l) => { const c = klass(l); return c === null ? <None /> : nameIn(d.house.places, c.placeId); } },
            { head: t("lines.people"), figure: true, cell: (l) => { const c = klass(l); return c === null ? <None /> : c.heads; } },
            { head: t("lines.pay"), figure: true, cell: (l) => f.money(l.amount) },
            { head: t("lines.settled"), cell: (l) => (l.at === null ? <None /> : <Mono>{f.when(l.at)}</Mono>) },
          ]} />
        )}
        {now.length > PAGE && !all ? <Btn small kind="quiet" onClick={() => setAll(true)}>{t("rec.showAll", { n: now.length })}</Btn> : null}
        <p className="tiny">{t("lines.one", { hours: setting(d.house, "settle_hours") })}{owner ? null : <> {t("lines.manager")}</>}</p>
      </Panel>
      {fixes.length > 0 ? (
        <Panel title={t("lines.fixes")}>
          <Table label={t("lines.fixes")} rows={fixes} rowKey={(l) => l.id} columns={[
            { head: t("shut.day"), main: true, cell: (l) => <Mono>{f.day(l.on)}</Mono> },
            { head: t("s.instructor"), cell: (l) => <bdi>{who(l)}</bdi> },
            { head: t("lines.why"), cell: (l) => (l.why === null ? <None /> : <bdi>{l.why}</bdi>) },
            { head: t("lines.pay"), figure: true, cell: (l) => `${l.amount > 0 ? "+" : ""}${f.money(l.amount)}` },
            { head: t("lines.written"), cell: (l) => (l.at === null ? <None /> : <Mono>{f.when(l.at)}</Mono>) },
          ]} />
        </Panel>
      ) : null}
      {owner ? <p className="tiny">{rich("lines.where")}</p> : null}
    </>
  );
}

/** When a statement was paid, and how; or that it isn't, whole or in part. */
export function PaidOn({ statement: s, payouts }: { statement: Statement; payouts: Payout[] }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const out = payouts.filter((x) => x.statement === s.id);
  if (out.length === 0) return <Chip tone="t-warn">{t("lines.unpaid")}</Chip>;
  return <>{s.paid < s.total ? <Chip tone="t-warn">{rich("lines.partPaid", { amount: f.money(s.paid) })}</Chip> : null}{out.map((x, i) => <span key={i} style={{ display: "block" }}><Mono>{f.day(x.on)}</Mono>{x.way === null ? null : <span className="tiny"> · {t(x.way === "bank-transfer" ? "pay.bank" : "lines.otherWay")}</span>}</span>)}</>;
}
function StatementRows({ statements, payouts, who }: { statements: Statement[]; payouts: Payout[]; who: (payee: string) => string }) {
  const { t } = useI18n();
  const f = useFormat();
  if (statements.length === 0) return <p className="sub">{t("lines.noStatements")}</p>;
  return (
    <Table label={t("teacher.tab.statements")} rows={statements} rowKey={(s) => s.id} columns={[
      { head: t("lines.no"), main: true, cell: (s) => <Mono>{s.no}</Mono> },
      { head: t("s.instructor"), cell: (s) => <bdi>{who(s.payee)}</bdi> },
      { head: t("lines.until"), cell: (s) => <Mono>{f.date(s.until)}</Mono> },
      { head: t("teacher.tab.lines"), figure: true, cell: (s) => s.lines },
      { head: t("lines.total"), figure: true, cell: (s) => f.money(s.total) },
      { head: t("lines.paid"), cell: (s) => <PaidOn statement={s} payouts={payouts} /> },
    ]} />
  );
}

function Statements({ port, d }: { port: StaffPort; d: Team }) {
  const { t, rich } = useI18n();
  const read = useRead(async () => ({ statements: await statementsOf(port), payouts: await payoutsOf(port) }), [port]);
  if (read.status !== "ready") return <Pending read={read} />;
  const name = (payee: string) => str(d.teachers.find((x) => idOf(x["payee_id"]) === payee)?.["name"]) ?? d.payees.find((x) => x.id === payee)?.name ?? "";
  return (
    <Panel title={t("teacher.tab.statements")}>
      <StatementRows statements={read.value.statements} payouts={read.value.payouts} who={name} />
      <p className="tiny">{rich("lines.where")}</p>
      {d.teachers.some((x) => yes(x["employed"])) ? <p className="tiny">{t("lines.payroll", { names: d.teachers.filter((x) => yes(x["employed"])).map((x) => str(x["name"]) ?? "").join(", ") })}</p> : null}
    </Panel>
  );
}
