/**
 * The timetable: a week at one location. Seven columns on a wide screen, a day at a time on a phone. The place is the one
 * picked in the header and kept on this device; the filters are for this visit. A private is never here, and a children's
 * class is only for somebody with a child.
 */
import { useMemo, useState } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { SessionCard, useEyes } from "../../components/SessionCard.tsx";
import { Loading, Nothing, Offline } from "../../components/States.tsx";
import { Btn, Icon, IconBtn, Mono, Note } from "../../components/ui.tsx";
import type { Closure, Session } from "../../data/port.ts";
import { addDays, dayIn, mondayOf, weekdayText, weekFrom } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { go, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { BookSheet } from "./BookSheet.tsx";
import { Standing } from "./Standing.tsx";

/** How many of the next week's first classes stand under this week's. */
const PEEK = 6;

function Filter({ label, value, options, onPick }: { label: string; value: string; options: { id: string; name: string }[]; onPick: (id: string) => void }) {
  const { t } = useI18n();
  const shown = options.find((o) => o.id === value)?.name;
  return (
    <span className={`btn btn-sm filter${shown === undefined ? "" : " on"}`}>
      <Icon name="list-filter" size={15} />
      <span aria-hidden="true">{shown ?? label}</span>
      <Icon name="chevron-down" size={14} />
      <select aria-label={label} value={value} onChange={(e) => onPick(e.target.value)}>
        <option value="">{t("tt.all", { what: label })}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </span>
  );
}

const closedOn = (closures: readonly Closure[], day: string, place: string | null) => closures.find((c) => day >= c.from && day <= c.to && (c.locationId === null || c.locationId === place));

export default function Timetable({ port, studio, house }: MemberScreenProps) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const { place, sheet, me, forId, mine } = useApp((s) => s);
  const eyes = useEyes();
  const today = dayIn(new Date(port.now()).toISOString(), studio.zone);
  const [monday, setMonday] = useState(() => mondayOf(today));
  const [picked, setPicked] = useState(today);
  const [type, setType] = useState("");
  const [level, setLevel] = useState("");
  const [who, setWho] = useState("");
  const thisWeek = monday === mondayOf(today);
  // What is theirs changes the counts too: a booking made or cancelled reads the week again.
  const read = useAsync(() => port.sessions(monday, addDays(monday, thisWeek ? 13 : 6)), [port, monday, thisWeek, me, mine]);

  const here = useMemo(() => {
    const ages = me?.children.find((c) => c.id === forId);
    const shown = (s: Session) => {
      const kind = house.types.find((x) => x.id === s.typeId);
      return s.locationId === place && (type === "" || s.typeId === type) && (level === "" || kind?.level === level) && (who === "" || s.instructorId === who) && (ages === undefined || kind?.kind === "kids" || ages.age === null || ages.age >= studio.consentAge);
    };
    const room = (s: Session) => house.rooms.findIndex((r) => r.id === s.roomId);
    return read.status === "ready" ? read.value.filter(shown).sort((a, b) => a.startsAt.localeCompare(b.startsAt) || room(a) - room(b)) : [];
  }, [read, house, place, type, level, who, me, forId, studio.consentAge]);
  const on = (day: string) => here.filter((s) => f.dayOf(s.startsAt) === day);
  const move = (weeks: number) => {
    const to = addDays(monday, weeks * 7);
    setMonday(to);
    setPicked(to === mondayOf(today) ? today : to);
  };

  const days = weekFrom(monday);
  const levels = [...new Set(house.types.map((x) => x.level).filter((x): x is string => x !== null))].map((x) => ({ id: x, name: x }));
  const teaching = read.status === "ready" ? house.instructors.filter((i) => read.value.some((s) => s.instructorId === i.id && s.locationId === place)) : house.instructors;
  const next = addDays(monday, 7);
  const later = thisWeek ? here.filter((s) => f.dayOf(s.startsAt) >= next && s.state === "planned") : [];
  const firstDay = later[0] === undefined ? null : f.dayOf(later[0].startsAt);
  const peek = later.filter((s) => f.dayOf(s.startsAt) === firstDay).slice(0, PEEK);
  const mineAt = eyes.me?.member === true ? (peek[0]?.membersOpenAt ?? null) : null;
  const allAt = peek[0]?.opensAt ?? null;
  const ahead = (at: string | null) => at !== null && Date.parse(at) > port.now();
  const closed = (day: string) => {
    const c = closedOn(house.closures, day, place);
    return c === undefined ? null : (
      <div className="card pad-s col closed">
        <Icon name="calendar-x" size={18} style={{ color: "var(--fg-muted)" }} />
        <b>{t("tt.closed")}</b>
        <span className="tiny" dir="auto">{c.reason}</span>
      </div>
    );
  };
  const listOf = (day: string) => {
    const list = on(day);
    if (list.length > 0) return list.map((s) => <SessionCard key={s.id} session={s} house={house} />);
    return closed(day) ?? <span className="tiny" style={{ padding: "4px 8px" }}>{t("tt.none")}</span>;
  };
  const name = house.locations.find((l) => l.id === place)?.name ?? "";
  const week = <Mono>{`${f.day(monday)} – ${f.day(addDays(monday, 6))}`}</Mono>;
  const nav = (
    <div className="row" style={{ gap: 6 }}>
      <IconBtn icon="chevron-left" label={t("tt.previous")} small onClick={() => move(-1)} />
      <b style={{ fontSize: 14 }} aria-live="polite">{week}</b>
      <IconBtn icon="chevron-right" label={t("tt.next")} small onClick={() => move(1)} />
    </div>
  );

  return (
    <>
      <div className="pageh">
        <div className="grow">
          <h1 className="h1">{t("nav.timetable")}</h1>
          {house.locations.length > 1 ? (
            <p className="tiny">
              <Icon name="map-pin" size={13} style={{ display: "inline-block", verticalAlign: "-2px" }} /> {t("tt.showing", { name })}
            </p>
          ) : null}
        </div>
        {nav}
      </div>
      <Standing port={port} />
      {port.has("book") ? null : <Note icon="info">{rich("state.waiting", { contact: studio.email ?? studio.phone ?? studio.name })}</Note>}
      <div className="days day-list" role="group" aria-label={t("tt.days")}>
        {days.map((d) => (
          <button key={d} type="button" className="day" aria-pressed={d === picked} aria-label={d === today ? `${f.day(d)}, ${t("tt.today")}` : f.day(d)} onClick={() => setPicked(d)}>
            <span>{weekdayText(locale, d)}</span>
            <b className="m">{Number(d.slice(8))}</b>
          </button>
        ))}
      </div>
      <div className="row wrap" role="group" aria-label={t("tt.filters")} style={{ gap: 8 }}>
        <Filter label={t("tt.type")} value={type} onPick={setType} options={house.types.filter((x) => x.kind === "class" || (me?.children.length ?? 0) > 0)} />
        <Filter label={t("tt.level")} value={level} onPick={setLevel} options={levels} />
        <Filter label={t("tt.instructor")} value={who} onPick={setWho} options={teaching} />
        {type + level + who !== "" ? (
          <Btn small kind="quiet" icon="x" onClick={() => { setType(""); setLevel(""); setWho(""); }}>
            {t("tt.clear")}
          </Btn>
        ) : null}
      </div>
      {read.status === "error" ? <Offline error={read.error} onRetry={read.reload} /> : read.status !== "ready" ? <Loading /> : (
        <>
          <section className="day-list col" aria-label={f.day(picked)}>
            <h2 className="h3">
              {f.day(picked)}
              {picked === today ? ` · ${t("tt.today")}` : ""}
            </h2>
            {listOf(picked)}
          </section>
          <div className="week">
            {days.map((d) => (
              <section key={d} className="col" style={{ gap: 8 }} aria-label={f.day(d)}>
                <h2 className="day-head" data-today={d === today}>
                  <Mono>{f.day(d)}</Mono>
                  {d === today ? <small> · {t("tt.today")}</small> : null}
                </h2>
                {listOf(d)}
              </section>
            ))}
          </div>
          {!thisWeek && here.length === 0 && days.every((d) => closedOn(house.closures, d, place) === undefined) ? <Nothing title={t("tt.nothing")}>{t("tt.nothingSub")}</Nothing> : null}
          {peek.length > 0 && firstDay !== null ? (
            <section className="col peek" style={{ gap: 10 }}>
              <h2 className="h2">{t("tt.nextWeek", { day: f.day(firstDay) })}</h2>
              {ahead(mineAt ?? allAt) ? (
                <Note icon="calendar-clock">{mineAt !== null && allAt !== null && ahead(allAt) ? rich("tt.opensYou", { when: f.when(mineAt), all: f.when(allAt) }) : rich("tt.opensAll", { when: f.when(allAt ?? mineAt!) })}</Note>
              ) : null}
              <div className="peek-row">
                {peek.map((s) => (
                  <SessionCard key={s.id} session={s} house={house} />
                ))}
              </div>
              <Btn small kind="quiet" style={{ alignSelf: "flex-start" }} onClick={() => { move(1); window.scrollTo?.(0, 0); }}>
                {t("tt.toNext")}
              </Btn>
            </section>
          ) : null}
        </>
      )}
      {sheet !== null ? <BookSheet key={`${sheet}-${forId ?? ""}`} port={port} studio={studio} house={house} sessionId={sheet} onPrices={() => go("prices")} /> : null}
    </>
  );
}
