/** The staff side's first screen: the day's classes at the location on show, and what needs somebody. An instructor has their own day. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { State } from "../../components/States.tsx";
import { Btn, Chip, IconBtn, Mono } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { isoWeek } from "../../lib/week.ts";
import { classesOn, houseOf, isPast, klassOf, lacksAges, lapsedOf, nameIn, rowsFor, setting, TAKES, todayOf, unsignedOf, type House, type Klass } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Cols, Count, Item, Kpi, Kpis, Link, None, Panel, Pending, Table } from "../../staff/parts.tsx";
import { dueOf, lastMonth, payGaps, type PayGap } from "../../staff/pay.ts";
import type { StaffPort } from "../../staff/port.ts";
import { usePress, useRead } from "../../staff/read.ts";
import { goStaff, tell, useStaff } from "../../staff/state.ts";
import MyDay from "./MyDay.tsx";
import { StateChip } from "./session/parts.tsx";
import { WaiveFee, type FeeView } from "./members/WaiveFee.tsx";
import { PickClass } from "./session/PickClass.tsx";

interface Day {
  house: House;
  classes: Klass[];
  unsigned: { klass: Klass; people: string[] }[];
  owed: { person: string; name: string; amount: number }[];
  requests: number | null;
  /** Withdrawals sent without signing in: the owner's. */
  notices: number;
  fees: FeeView[];
  offers: { id: string; person: string; name: string; klass: Klass | null; until: string }[];
  lapsed: number;
  blocked: { id: string; name: string; until: string }[];
  refused: number;
  noPay: Klass[];
  /** Who teaches for pay and Earnings lacks, or whose settled classes have no line there. */
  gaps: PayGap[];
  /** Children's classes nobody can book online until they say their ages: the names, for whoever can put it right. */
  noAges: string[];
  /** Money the studio took itself for a class that gives it back: only the studio can. */
  back: { id: string; person: string; name: string; amount: number }[];
  /** Late cancels with a reason to show that nobody answered, by class. */
  reasons: string[];
}

async function dayOf(port: StaffPort, place: string | null): Promise<Day> {
  const day = todayOf(port);
  const nowIso = new Date(port.now()).toISOString();
  const here = (row: Row, column = "location_id") => place === null || row[column] === place || (row[column] ?? null) === null;
  const can = (table: string) => port.me().can(table, "read");
  const none = Promise.resolve([] as Row[]);
  const [house, all, owed, requests, notices, fees, waiting, visits, people, refusals, back, reasons] = await Promise.all([
    houseOf(port),
    classesOn(port, day),
    can("owed") ? port.rows("owed", { where: [{ column: "state", op: "eq", value: "unpaid" }] }) : none,
    port.desk.waitingRequests(),
    can("withdrawal_notices") ? port.rows("withdrawal_notices", { where: [{ column: "checked", op: "eq", value: false }] }) : none,
    port.rows("fees", { where: [{ column: "state", op: "eq", value: "waiting" }, { column: "still_charged", op: "eq", value: 1 }] }),
    port.rows("waiting_list", { where: [{ column: "state", op: "eq", value: "offered" }] }),
    port.desk.lastVisits(),
    port.rows("people"),
    can("slot_refusals") ? port.rows("slot_refusals", { where: [{ column: "seen", op: "eq", value: false }] }) : none,
    port.rows("bookings", { where: [{ column: "to_give_back", op: "gt", value: 0 }] }),
    port.rows("bookings", { where: [{ column: "reason_open", op: "eq", value: 1 }] }),
  ]);
  const classes = all.filter((c) => place === null || c.placeId === place);
  const name = new Map(people.map((p) => [String(p["id"]), str(p["name"]) ?? ""]));
  const coming = classes.filter((c) => c.state === "planned" && !isPast(port, c.endsAt));
  const bookings = await rowsFor(port, "bookings", "session_id", coming.map((c) => c.id), [{ column: "state", op: "in", value: TAKES }]);
  const signed = await unsignedOf(port, [...new Set(bookings.map((b) => String(b["person_id"])))]);
  const offered = await rowsFor(port, "sessions", "id", waiting.map((w) => String(w["session_id"])));
  const gaps = await payGaps(port, lastMonth(port));
  const ahead = port.me().role === "owner" ? await port.rows("sessions", { where: [{ column: "starts_at", op: "gte", value: nowIso }, { column: "pay_missing", op: "eq", value: 1 }] }) : [];
  return {
    house, classes,
    unsigned: signed === null ? [] : coming.map((klass) => ({ klass, people: bookings.filter((b) => b["session_id"] === klass.id && signed.missing.has(String(b["person_id"]))).map((b) => name.get(String(b["person_id"])) ?? "") })).filter((x) => x.people.length > 0),
    owed: owed.filter((o) => here(o)).map((o) => ({ person: String(o["person_id"]), name: name.get(String(o["person_id"])) ?? "", amount: num(o["due"]) ?? 0 })),
    requests, notices: notices.length,
    fees: fees.filter((f) => here(f)).map((f) => ({ id: String(f["id"]), person: String(f["payer_id"]), name: name.get(String(f["payer_id"])) ?? "", title: str(f["title"]) ?? "", at: String(f["class_at"]), amount: num(f["amount"]) ?? 0, until: String(f["waive_until"]) })).sort((a, b) => a.until.localeCompare(b.until)),
    offers: waiting.filter((w) => here(w) && !isPast(port, str(w["offer_until"]))).map((w) => {
      const s = offered.find((x) => x["id"] === w["session_id"]);
      return { id: String(w["id"]), person: String(w["person_id"]), name: name.get(String(w["person_id"])) ?? "", klass: s === undefined ? null : klassOf(s), until: String(w["offer_until"]) };
    }),
    lapsed: lapsedOf(port, visits, people).filter((p) => place === null || p["home_location_id"] === place).length,
    blocked: people.filter((p) => str(p["blocked_until"]) !== null && !isPast(port, str(p["blocked_until"])) && (place === null || p["home_location_id"] === place)).map((p) => ({ id: String(p["id"]), name: str(p["name"]) ?? "", until: String(p["blocked_until"]) })),
    refused: refusals.filter((r) => here(r)).length,
    gaps,
    noPay: ahead.map(klassOf).filter((c) => c.state === "planned"),
    noAges: port.me().can("class_types", "update") ? [...house.types.values()].filter(lacksAges).map((k) => str(k["name"]) ?? "") : [],
    back: back.filter((b) => here(b)).map((b) => ({ id: String(b["id"]), person: String(b["payer_id"] ?? b["person_id"]), name: name.get(String(b["payer_id"] ?? b["person_id"])) ?? "", amount: num(b["to_give_back"]) ?? 0 })),
    reasons: reasons.filter((b) => here(b)).map((b) => String(b["session_id"])),
  };
}

export default function Today(props: ScreenProps) {
  return props.port.me().role === "instructor" ? <MyDay {...props} /> : <DeskDay {...props} />;
}

function DeskDay({ port }: ScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const place = useStaff((s) => s.place);
  const day = todayOf(port);
  const read = useRead(() => dayOf(port, place), [port, place, day]);
  const [walkIn, setWalkIn] = useState(false);
  const now = new Date(port.now()).toISOString();
  const d = read.status === "ready" ? read.value : null;
  const sum = (of: (c: Klass) => number) => d?.classes.reduce((n, c) => n + of(c), 0) ?? 0;
  return (
    <Page
      title={t("staffnav.today")}
      sub={<><Mono>{f.day(day)}</Mono> · {t("today.week", { n: isoWeek(day) })} · <Mono>{f.time(now)}</Mono></>}
      actions={
        <>
          <Btn small icon="scan-line" onClick={() => goStaff("checkin")}>{t("staffnav.checkin")}</Btn>
          <Btn small kind="primary" icon="user-plus" onClick={() => setWalkIn(true)}>{t("walkin.title")}</Btn>
        </>
      }
    >
      <Pending read={read} />
      {d !== null ? (
        <>
          {port.me().role === "owner" && str(d.house.settings["studio_name"]) === null ? <State tone="t-info" icon="rocket" title={t("firstrun.start")} action={<Btn small kind="primary" onClick={() => goStaff("setup")}>{t("firstrun.title")}</Btn>}>{t("firstrun.startSub")}</State> : null}
          <Kpis>
            <Kpi label={t("staffnav.sessions")} value={d.classes.length} />
            <Kpi label={t("s.booked")} value={sum((c) => c.booked)} />
            <Kpi label={t("s.checkedIn")} value={sum((c) => c.came)} />
            <Kpi label={t("s.waiting")} value={sum((c) => c.waiting)} />
          </Kpis>
          <Cols wide="1.55fr 1fr">
            <Panel title={t("today.classes")} right={<Chip>{t("s.nClasses", { n: d.classes.length })}</Chip>}>
              {d.classes.length === 0 ? <p className="sub">{t("staff.noClasses")}</p> : (
                <>
                  <Table
                    label={t("today.classes")}
                    rows={d.classes}
                    rowKey={(c) => c.id}
                    columns={[
                      { head: t("s.time"), figure: true, cell: (c) => f.span(c.startsAt, c.endsAt) },
                      { head: t("s.class"), main: true, cell: (c) => <><Link view="session" rest={c.id} className="s-plain">{c.title}</Link>{c.sub ? <span className="tiny" style={{ display: "block" }}>{t("s.withSub", { name: nameIn(d.house.teachers, c.teacherId).split(" ")[0]! })}</span> : null}</> },
                      { head: t("s.room"), cell: (c) => <>{nameIn(d.house.rooms, c.roomId)}{place === null ? <span className="tiny" style={{ display: "block" }}>{nameIn(d.house.places, c.placeId)}</span> : null}</> },
                      { head: t("s.instructor"), cell: (c) => nameIn(d.house.teachers, c.teacherId) || <None /> },
                      { head: t("s.booked"), figure: true, cell: (c) => `${String(c.booked)} / ${String(c.places)}` },
                      { head: t("s.in"), figure: true, cell: (c) => (c.came > 0 || isPast(port, c.startsAt) ? c.came : <None />) },
                      { head: t("s.waiting"), figure: true, cell: (c) => c.waiting },
                      { head: "", cell: (c) => <StateChip klass={c} port={port} /> },
                      { head: "", wide: true, cell: (c) => <IconBtn small kind="quiet" icon="chevron-right" label={t("today.open", { title: c.title, time: f.time(c.startsAt) })} onClick={() => goStaff("session", c.id)} /> },
                    ]}
                  />
                  <p className="tiny">{t("today.counts")}</p>
                </>
              )}
            </Panel>
            <NeedsYou d={d} port={port} place={place} />
          </Cols>
        </>
      ) : null}
      {walkIn && d !== null ? <PickClass port={port} house={d.house} classes={d.classes} onClose={() => setWalkIn(false)} /> : null}
    </Page>
  );
}

function NeedsYou({ d, port, place }: { d: Day; port: StaffPort; place: string | null }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [waive, setWaive] = useState<FeeView | null>(null);
  const press = usePress();
  const owner = port.me().role === "owner";
  const where = place === null ? null : nameIn(d.house.places, place);
  const gapDue = d.gaps.reduce((sum, g) => sum + dueOf(g), 0);
  const n = d.unsigned.length + d.owed.length + (d.requests ?? 0) + d.notices + d.fees.length + d.offers.length + (d.lapsed > 0 ? 1 : 0) + d.blocked.length + (d.refused > 0 ? 1 : 0) + (d.noPay.length > 0 ? 1 : 0) + (d.gaps.length > 0 ? 1 : 0) + (d.noAges.length > 0 ? 1 : 0) + d.back.length + (d.reasons.length > 0 ? 1 : 0);
  return (
    <Panel title={t("needs.title")} right={<Count n={n} tone={n > 0 ? "t-warn" : "t-n"} />}>
      <ul>
        {d.unsigned.map(({ klass, people }) => (
          <Item key={klass.id} icon="scroll-text" tone="var(--warn)" title={rich("needs.rules", { n: people.length, title: <bdi>{klass.title}</bdi>, time: f.time(klass.startsAt) })} sub={<><bdi>{people.join(", ")}</bdi> · {t("needs.rulesSub")}</>} action={<Btn small onClick={() => goStaff("session", klass.id)}>{t("needs.openClass")}</Btn>} />
        ))}
        {d.owed.map((o) => (
          <Item key={o.person} icon="credit-card" tone="var(--danger)" title={rich("needs.owed", { name: <bdi>{o.name}</bdi>, amount: f.money(o.amount) })} sub={t("needs.owedSub")} action={<Btn small onClick={() => goStaff("member", o.person)}>{t("s.open")}</Btn>} />
        ))}
        {d.owed.length === 0 ? <Item icon="credit-card" tone="var(--fg-subtle)" title={where === null ? t("needs.noOwed") : t("needs.noOwedAt", { place: where })} sub={t("needs.noOwedSub")} /> : null}
        {d.requests !== null && d.requests > 0 ? (
          <Item icon="file-text" tone="var(--info)" title={t("needs.requests", { n: d.requests })} sub={t(owner ? "needs.requestsOwner" : "needs.requestsCount")} action={owner ? <Btn small kind="primary" onClick={() => goStaff("members", "requests")}>{t("needs.openRequests")}</Btn> : undefined} />
        ) : null}
        {d.notices > 0 ? <Item icon="undo-2" tone="var(--warn)" title={t("needs.notices", { n: d.notices })} sub={t("needs.noticesSub")} action={<Btn small onClick={() => goStaff("members", "withdrawals")}>{t("s.open")}</Btn>} /> : null}
        {d.fees.length > 0 ? (
          <Item icon="hourglass" tone="var(--warn)" title={t("needs.fees", { n: d.fees.length })} sub={t("needs.feesSub", { n: setting(d.house, "fee_waive_hours") })}>
            <ul className="col" style={{ gap: 8, marginTop: 8 }}>
              {d.fees.map((fee) => (
                <li key={fee.id} className="row" style={{ gap: 10 }}>
                  <span className="grow">
                    <Link view="member" rest={fee.person}><bdi>{fee.name}</bdi></Link> · <bdi>{fee.title}</bdi> <Mono>{f.when(fee.at)}</Mono> · <Mono>{f.money(fee.amount)}</Mono>
                    <span className="tiny" style={{ display: "block" }}>{rich("needs.waiveUntil", { when: f.when(fee.until) })}</span>
                  </span>
                  <Btn small aria-label={t("needs.waiveFor", { name: fee.name })} onClick={() => setWaive(fee)}>{t("waive.do")}</Btn>
                </li>
              ))}
            </ul>
          </Item>
        ) : null}
        {d.back.map((b) => <Item key={b.id} icon="undo-2" tone="var(--warn)" title={rich("needs.giveBack", { amount: f.money(b.amount), name: <bdi>{b.name}</bdi> })} sub={t("needs.giveBackSub")} action={<Btn small busy={press.busy} aria-label={t("needs.gaveBackFor", { name: b.name })} onClick={() => void press.press(async () => { await port.update("bookings", b.id, { given_back_at: new Date(port.now()).toISOString() }); })}>{t("needs.gaveBack")}</Btn>} />)}
        {d.reasons.length > 0 ? <Item icon="file-text" tone="var(--info)" title={t("needs.reasons", { n: d.reasons.length })} sub={t("needs.reasonsSub")} action={<Btn small onClick={() => goStaff("session", d.reasons[0]!)}>{t("needs.openClass")}</Btn>} /> : null}
        {d.offers.length > 0 ? (
          <Item icon="timer" tone="var(--info)" title={t("needs.offers", { n: d.offers.length })} sub={d.offers.map((o) => <span key={o.id} style={{ display: "block" }}><bdi>{o.name}</bdi>{o.klass === null ? null : <> · {o.klass.title} <Mono>{f.when(o.klass.startsAt)}</Mono></>} · {rich("needs.offerUntil", { time: f.time(o.until) })}</span>)} />
        ) : null}
        {d.lapsed > 0 ? <Item icon="user-x" tone="var(--fg-muted)" title={t("needs.lapsed", { n: d.lapsed })} sub={where === null ? t("needs.lapsedSub") : t("needs.lapsedAt", { place: where })} action={<Btn small onClick={() => goStaff("members", "lapsed")}>{t("needs.seeList")}</Btn>} /> : null}
        {d.blocked.map((b) => (
          <Item key={b.id} icon="ban" tone="var(--danger)" title={rich("needs.blocked", { name: <bdi>{b.name}</bdi>, day: f.day(b.until) })} sub={t("needs.blockedSub", { n: setting(d.house, "strikes_count"), days: setting(d.house, "strikes_days") })} action={<Btn small onClick={() => goStaff("member", b.id)}>{t("s.open")}</Btn>} />
        ))}
        {d.refused > 0 ? <Item icon="calendar-x" tone="var(--warn)" title={t("needs.refused", { n: d.refused })} sub={t("needs.refusedSub")} action={<Btn small onClick={() => goStaff("schedule")}>{t("s.open")}</Btn>} /> : null}
        {d.noPay.length > 0 ? <Item icon="triangle-alert" tone="var(--warn)" title={t("needs.noPay", { n: d.noPay.length })} sub={rich("needs.noPaySub", { name: <bdi>{nameIn(d.house.teachers, d.noPay[0]!.teacherId)}</bdi>, when: f.when(d.noPay[0]!.startsAt) })} action={<Btn small onClick={() => goStaff("instructors")}>{t("s.open")}</Btn>} /> : null}
        {d.gaps.length > 0 ? <Item icon="triangle-alert" tone="var(--warn)" title={t("needs.noPayee", { n: d.gaps.length })} sub={<><bdi>{d.gaps.map((g) => str(g.teacher["name"]) ?? "").join(", ")}</bdi> · {gapDue > 0 ? rich("needs.noPayeeDue", { amount: f.money(gapDue) }) : t("needs.noPayeeSub")}</>} action={<Btn small onClick={() => goStaff("instructors")}>{t("s.open")}</Btn>} /> : null}
        {d.noAges.length > 0 ? <Item icon="triangle-alert" tone="var(--warn)" title={t("needs.noAges", { n: d.noAges.length })} sub={<><bdi>{d.noAges.join(", ")}</bdi> · {t("needs.noAgesSub")}</>} action={<Btn small onClick={() => goStaff("places", "kinds")}>{t("s.open")}</Btn>} /> : null}
      </ul>
      {waive !== null ? <WaiveFee port={port} fee={waive} onClose={(done) => { setWaive(null); if (done) tell(t("waive.done")); }} /> : null}
    </Panel>
  );
}
