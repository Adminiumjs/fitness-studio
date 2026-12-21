/** A week of classes, a day at a time: the desk's way to any class but today's, and an instructor's own list. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Btn, IconBtn, Mono } from "../../components/ui.tsx";
import { addDays, dayIn, mondayOf, weekdayText, weekFrom } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { isoWeek } from "../../lib/week.ts";
import { classesFrom, houseOf, isPast, nameIn, todayOf } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Link, None, Panel, Pending, Table } from "../../staff/parts.tsx";
import { useRead } from "../../staff/read.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { StateChip } from "./session/parts.tsx";

export default function Sessions({ port }: ScreenProps) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const place = useStaff((s) => s.place);
  const today = todayOf(port);
  const [day, setDay] = useState(today);
  const monday = mondayOf(day);
  const mine = port.me().role === "instructor";
  const read = useRead(async () => ({ house: await houseOf(port), classes: await classesFrom(port, monday, addDays(monday, 7)) }), [port, monday]);
  const d = read.status === "ready" ? read.value : null;
  const week = (d?.classes ?? []).filter((c) => mine || place === null || c.placeId === place);
  const shown = week.filter((c) => dayIn(c.startsAt, port.zone()) === day);
  return (
    <Page
      title={t(mine ? "staffnav.mysessions" : "staffnav.sessions")}
      sub={<>{t("today.week", { n: isoWeek(day) })} · <Mono>{`${f.day(monday)} – ${f.day(addDays(monday, 6))}`}</Mono></>}
      actions={
        <span className="row" style={{ gap: 6 }}>
          <IconBtn small icon="chevron-left" label={t("week.before")} onClick={() => setDay(addDays(day, -7))} />
          <Btn small disabled={day === today} onClick={() => setDay(today)}>{t("staffnav.today")}</Btn>
          <IconBtn small icon="chevron-right" label={t("week.after")} onClick={() => setDay(addDays(day, 7))} />
        </span>
      }
    >
      <div className="s-days" role="group" aria-label={t("week.days")}>
        {weekFrom(monday).map((one) => (
          <button key={one} type="button" className="btn" aria-pressed={one === day} onClick={() => setDay(one)}>
            <span>{weekdayText(locale, one)}</span>
            <Mono>{Number(one.slice(8))}</Mono>
            <span className="tiny">{t("s.nClasses", { n: week.filter((c) => dayIn(c.startsAt, port.zone()) === one).length })}</span>
          </button>
        ))}
      </div>
      <Pending read={read} />
      {d !== null ? (
        <Panel title={f.day(day)}>
          {shown.length === 0 ? <p className="sub">{t("week.none")}</p> : (
            <Table
              label={t("staffnav.sessions")}
              rows={shown}
              rowKey={(c) => c.id}
              columns={[
                { head: t("s.time"), figure: true, cell: (c) => f.span(c.startsAt, c.endsAt) },
                { head: t("s.class"), main: true, cell: (c) => <Link view="session" rest={c.id} className="s-plain">{c.title}</Link> },
                { head: t("s.room"), cell: (c) => `${nameIn(d.house.rooms, c.roomId)}, ${nameIn(d.house.places, c.placeId)}` },
                ...(mine ? [] : [{ head: t("s.instructor"), cell: (c: (typeof shown)[number]) => (c.teacherId === null ? <None /> : c.sub ? t("s.withSub", { name: nameIn(d.house.teachers, c.teacherId) }) : nameIn(d.house.teachers, c.teacherId)) }]),
                { head: t("s.booked"), figure: true, cell: (c) => `${String(c.booked)} / ${String(c.places)}` },
                { head: t("s.in"), figure: true, cell: (c) => (isPast(port, c.startsAt) ? c.heads : <None />) },
                { head: t("s.waiting"), figure: true, cell: (c) => c.waiting },
                { head: "", cell: (c) => <StateChip klass={c} port={port} /> },
                { head: "", wide: true, cell: (c) => <IconBtn small kind="quiet" icon="chevron-right" label={t("today.open", { title: c.title, time: f.time(c.startsAt) })} onClick={() => goStaff("session", c.id)} /> },
              ]}
            />
          )}
        </Panel>
      ) : null}
    </Page>
  );
}
