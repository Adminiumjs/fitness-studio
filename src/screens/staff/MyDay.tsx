/** An instructor's day at all their locations: today's classes, the next ones, who stands in for them, and their pay this month. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Btn, Chip, Icon, Mono } from "../../components/ui.tsx";
import { addDays, instantIn } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { classesFrom, early, houseOf, isPast, klassOf, nameIn, todayOf, type House, type Klass } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Cols, Panel, Pending, Stack } from "../../staff/parts.tsx";
import { hasEarnings, linesSince } from "../../staff/pay.ts";
import type { StaffPort } from "../../staff/port.ts";
import { useRead } from "../../staff/read.ts";
import { goStaff } from "../../staff/state.ts";
import { HeadCount } from "./session/HeadCount.tsx";
import { StateChip } from "./session/parts.tsx";

export function ClassCard({ port, house, klass: c, onTaught, dated = false }: { port: StaffPort; house: House; klass: Klass; onTaught: (c: Klass) => void; dated?: boolean }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const over = isPast(port, c.endsAt);
  return (
    <li className="s-quote col" style={{ gap: 8 }}>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <span style={{ minWidth: 96, flexShrink: 0 }}>
          <Mono>{f.span(c.startsAt, c.endsAt)}</Mono>
          {dated ? <span className="tiny" style={{ display: "block" }}><Mono>{f.day(c.startsAt)}</Mono></span> : null}
        </span>
        <span className="grow">
          <b>{c.title}</b>
          <span className="tiny" style={{ display: "block" }}>
            {nameIn(house.rooms, c.roomId)} · {nameIn(house.places, c.placeId)} · {rich("s.nOf", { n: c.booked, of: c.places })}
            {c.waiting > 0 ? <> · {t("wait.n", { n: c.waiting })}</> : null}
          </span>
        </span>
        {over || c.state === "cancelled" ? <StateChip klass={c} port={port} /> : null}
      </div>
      {c.state === "cancelled" ? null : (
        <div className="row wrap" style={{ gap: 8 }}>
          {c.state === "planned" && isPast(port, c.startsAt) ? <Btn small kind="primary" icon="check" onClick={() => onTaught(c)}>{t("taught.markN", { n: c.heads })}</Btn> : null}
          <Btn small icon="users-round" onClick={() => goStaff("session", c.id)}>{t(over ? "s.open" : "roster.coming")}</Btn>
          {c.state === "taught" && c.pay !== null ? <span className="tiny">{rich("pay.peopleTo", { n: c.heads, amount: f.money(c.pay) })}{c.settlesAt === null ? null : <> · {rich("pay.settles", { when: f.when(c.settlesAt) })}</>}</span> : null}
        </div>
      )}
    </li>
  );
}

export default function MyDay({ port }: ScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const day = todayOf(port);
  const [taught, setTaught] = useState<Klass | null>(null);
  const read = useRead(async () => {
    const mine = port.me().id;
    const [house, classes, lines] = await Promise.all([houseOf(port), classesFrom(port, day, addDays(day, 15)), hasEarnings(port) ? linesSince(port, instantIn(`${day.slice(0, 7)}-01`, "00:00", port.zone())) : []]);
    // Classes somebody else teaches for them are theirs to know of where their role reads them.
    const away = (await port.rows("sessions", { where: [{ column: "starts_at", op: "gte", value: new Date(port.now()).toISOString() }, { column: "substitute", op: "eq", value: 1 }] })).map(klassOf).filter((c) => c.usualId === mine && c.teacherId !== mine);
    const later = classes.filter((c) => c.startsAt >= instantIn(addDays(day, 1), "00:00", port.zone()) && c.state === "planned").sort(early);
    return { house, today: classes.filter((c) => c.startsAt < instantIn(addDays(day, 1), "00:00", port.zone())), next: later.slice(0, 3), away, lines };
  }, [port, day]);
  const d = read.status === "ready" ? read.value : null;
  return (
    <Page title={t("staffnav.today")} sub={<><Mono>{f.day(day)}</Mono> · <Mono>{f.time(new Date(port.now()).toISOString())}</Mono></>}>
      <Pending read={read} />
      {d !== null ? (
        <Cols wide="1.4fr 1fr">
          <Panel title={t("today.mine")} right={<Chip icon="map-pin">{t("staff.allPlaces")}</Chip>}>
            {d.today.length === 0 ? <p className="sub">{t("staff.noClasses")}</p> : <ul className="col" style={{ gap: 10 }}>{d.today.map((c) => <ClassCard key={c.id} port={port} house={d.house} klass={c} onTaught={setTaught} />)}</ul>}
          </Panel>
          <Stack>
            <Panel title={t("today.next")}>
              {d.next.length === 0 ? <p className="sub">{t("today.nothingNext")}</p> : <ul className="col" style={{ gap: 10 }}>{d.next.map((c) => <ClassCard key={c.id} port={port} house={d.house} klass={c} onTaught={setTaught} dated />)}</ul>}
              {d.away.map((c) => (
                <p key={c.id} className="tiny row" style={{ gap: 8 }}><Icon name="shuffle" style={{ color: "var(--info)" }} /><span>{rich("today.away", { name: <bdi>{nameIn(d.house.teachers, c.teacherId)}</bdi>, title: <bdi>{c.title}</bdi>, when: f.when(c.startsAt) })}</span></p>
              ))}
            </Panel>
            {hasEarnings(port) ? (
              <Panel title={t("pay.month")}>
                <p><Mono>{f.money(d.lines.reduce((n, l) => n + l.amount, 0))}</Mono> <span className="tiny">{t("pay.fromClasses", { n: d.lines.filter((l) => l.kind === "class").length })}</span></p>
                <Btn small onClick={() => goStaff("mypay")}>{t("staffnav.mypay")}</Btn>
              </Panel>
            ) : null}
          </Stack>
        </Cols>
      ) : null}
      {taught !== null ? <HeadCount port={port} klass={taught} onClose={() => setTaught(null)} /> : null}
    </Page>
  );
}
