/** The week as it repeats: each room's classes, the days nothing runs, what could not be made and why, and what somebody changed by hand. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Btn, Chip, IconBtn, Mono, Note } from "../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../data/rows.ts";
import { addDays, weekdayText } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { firstName, houseOf, klassOf, nameIn, setting, todayOf, type House, type Klass } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Count, Item, Link, Panel, Pending, Problem, Table, Waits } from "../../staff/parts.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { usePress, useRead } from "../../staff/read.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { ClosureSheet } from "./timetable/ClosureSheet.tsx";
import { Holidays } from "./timetable/Holidays.tsx";
import { SlotSheet } from "./timetable/SlotSheet.tsx";

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
/** A day of the week in the page's language: any Monday stands for Mondays. */
export const dayName = (locale: string, day: string, width: "short" | "long" = "long"): string => weekdayText(locale, addDays("2026-10-12", DAYS.indexOf(day as "mon")), width);
export const endOf = (starts: string, minutes: number): string => {
  const [h, m] = starts.split(":").map(Number) as [number, number];
  const at = (h * 60 + m + minutes) % 1440;
  return `${String(Math.floor(at / 60)).padStart(2, "0")}:${String(at % 60).padStart(2, "0")}`;
};

interface Week { house: House; slots: Row[]; closures: Row[]; refusals: Row[]; hands: Klass[]; until: string | null; noPay: Set<string>; today: string }
async function weekOf(port: StaffPort, place: string | null): Promise<Week> {
  const now = new Date(port.now()).toISOString();
  const at = (r: Row) => place === null || r["location_id"] === place;
  const [house, slots, closures, refusals, ahead] = await Promise.all([
    houseOf(port), port.rows("timetable_slots"), port.rows("closures"), port.rows("slot_refusals", { where: [{ column: "seen", op: "eq", value: false }] }), port.rows("sessions", { where: [{ column: "starts_at", op: "gte", value: now }] }),
  ]);
  const coming = ahead.map(klassOf).filter((c) => (place === null || c.placeId === place) && c.state !== "cancelled").sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const today = todayOf(port);
  return {
    house, today, slots: slots.filter((s) => at(s) && yes(s["active"]) && (s["until_on"] == null || String(s["until_on"]).slice(0, 10) >= today)).sort((a, b) => String(a["starts"]).localeCompare(String(b["starts"]))),
    closures: closures.filter((c) => (at(c) || c["location_id"] == null) && yes(c["active"]) && String(c["to_on"]).slice(0, 10) >= today).sort((a, b) => String(a["from_on"]).localeCompare(String(b["from_on"]))),
    refusals: refusals.filter(at), hands: coming.filter((c) => c.byHand.length > 0 || c.sub), until: coming.filter((c) => c.slotId !== null).at(-1)?.startsAt ?? null, noPay: new Set(coming.filter((c) => c.payMissing && c.teacherId !== null).map((c) => c.teacherId!)),
  };
}

type Open = { slot: Row | null; room?: string } | { closure: Row | null } | "holidays" | null;

export default function Timetable({ port }: ScreenProps) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const { place, places } = useStaff((s) => s);
  const read = useRead(() => weekOf(port, place), [port, place]);
  const [open, setOpen] = useState<Open>(null);
  const press = usePress();
  const d = read.status === "ready" ? read.value : null;
  const s = d?.house.settings ?? {};
  const mine = new Set(places.map((p) => p.id));
  const rooms = d === null ? [] : [...d.house.rooms.values()].filter((r) => yes(r["active"]) && (place === null ? mine.has(String(r["location_id"])) : r["location_id"] === place));
  return (
    <Page title={t("staffnav.timetable")} sub={d === null ? undefined : rich("week.slots", { n: d.slots.length })} actions={<><Btn small icon="building-2" onClick={() => goStaff("places")}>{t("places.title")}</Btn><Btn small kind="primary" icon="plus" disabled={d === null} onClick={() => setOpen({ slot: null })}>{t("weekly.add")}</Btn></>}>
      <Pending read={read} />
      {d !== null ? (
        <>
          <div className="row wrap" style={{ gap: 8 }}>
            <Chip tone="t-info" icon="calendar-range" wrap>{rich("week.ahead", { n: setting(d.house, "weeks_ahead") })}{d.until === null ? null : <> · {rich("week.madeTo", { day: f.day(d.until) })}</>}</Chip>
            <Chip tone="t-info" icon="calendar-clock" wrap>{s["opening"] === "weekly" ? rich("week.opensWeekly", { day: <span>{dayName(locale, String(s["release_day"]))}</span>, time: str(s["release_time"]) ?? "00:00", n: setting(d.house, "members_earlier_hours") }) : rich("week.opensRolling", { n: setting(d.house, "open_days") })}</Chip>
          </div>
          {!port.desk.open("preview") ? <Waits door="preview" /> : null}
          {rooms.length === 0 ? <Panel title={t("week.noRooms")}><p className="sub">{t("week.noRoomsSub")}</p></Panel> : null}
          {rooms.map((r) => (
            <RoomWeek key={String(r["id"])} room={r} d={d} onOpen={(slot) => setOpen({ slot })} onAdd={() => setOpen({ slot: null, room: String(r["id"]) })} />
          ))}
          <div className="s-three">
            <Panel title={t("shut.title")} right={<span className="row" style={{ gap: 6 }}>{port.desk.open("holidays") ? <Btn small icon="copy" onClick={() => setOpen("holidays")}>{t("shut.holidays")}</Btn> : null}<IconBtn small icon="plus" label={t("shut.add")} onClick={() => setOpen({ closure: null })} /></span>}>
              {d.closures.length === 0 ? <p className="sub">{t("shut.none")}</p> : (
                <Table label={t("shut.title")} rows={d.closures} rowKey={(c) => String(c["id"])} columns={[
                  { head: t("shut.days"), main: true, figure: true, cell: (c) => { const [a, b] = [String(c["from_on"]).slice(0, 10), String(c["to_on"]).slice(0, 10)]; return a === b ? f.day(a) : `${f.day(a)} – ${f.day(b)}`; } },
                  { head: t("shut.where"), cell: (c) => (c["location_id"] == null ? t("staff.allPlaces") : nameIn(d.house.places, String(c["location_id"]))) },
                  { head: t("shut.why"), cell: (c) => <bdi>{str(c["reason"])}</bdi> },
                  // What closes everywhere is the owner's to change.
                  { head: "", cell: (c) => (c["location_id"] == null && port.me().role !== "owner" ? null : <IconBtn small kind="quiet" icon="pencil" label={t("shut.edit", { reason: str(c["reason"]) ?? "" })} onClick={() => setOpen({ closure: c })} />) },
                ]} />
              )}
              <p className="tiny">{t("shut.note")}</p>
            </Panel>
            <Panel title={t("notmade.title")} right={<Count n={d.refusals.length} tone={d.refusals.length > 0 ? "t-warn" : "t-n"} />}>
              {d.refusals.length === 0 ? <p className="sub">{t("notmade.none")}</p> : null}
              {d.refusals.map((r) => {
                const slot = d.slots.find((x) => String(x["id"]) === String(r["slot_id"]));
                const reason = r["reason"] === "instructor" || r["reason"] === "room" ? r["reason"] : "other";
                return (
                  <div key={String(r["id"])} className="col" style={{ gap: 8 }}>
                    <Note tone="t-warn" icon="calendar-x"><b><Mono>{`${f.day(String(r["slot_on"]))}${slot === undefined ? "" : ` ${String(slot["starts"])}`}`}</Mono> {slot === undefined ? null : nameIn(d.house.types, String(slot["class_type_id"]))}</b><br />{t(`notmade.${reason}`)}{str(r["detail"]) === null ? null : <> <bdi>{str(r["detail"])}</bdi></>}</Note>
                    <div className="row wrap">
                      {slot === undefined ? null : <Btn small onClick={() => setOpen({ slot })}>{t("notmade.open")}</Btn>}
                      <Btn small kind="quiet" busy={press.busy} onClick={() => void press.press(async () => { await port.update("slot_refusals", String(r["id"]), { seen: true }); })}>{t("notmade.leave")}</Btn>
                    </div>
                  </div>
                );
              })}
              <Problem error={press.error} />
              <p className="tiny">{t("notmade.note")}</p>
            </Panel>
            <Panel title={t("byhand.title")} right={<Count n={d.hands.length} />}>
              {d.hands.length === 0 ? <p className="sub">{t("byhand.none")}</p> : (
                <ul>
                  {d.hands.map((c) => (
                    <Item key={c.id} icon="pencil" tone="var(--fg-muted)" title={<Link view="session" rest={c.id} className="s-plain">{c.title} <Mono>{f.when(c.startsAt)}</Mono></Link>} sub={[...c.byHand.map((h) => t(`byhand.${h}`)), ...(c.sub ? [t("s.withSub", { name: firstName(nameIn(d.house.teachers, c.teacherId)) })] : []), ...(c.note === null ? [] : [c.note])].join(" · ")} />
                  ))}
                </ul>
              )}
              <p className="tiny">{t("byhand.note")}</p>
            </Panel>
          </div>
          {open !== null && typeof open === "object" && "slot" in open ? <SlotSheet port={port} house={d.house} slot={open.slot} rooms={rooms} {...(open.room === undefined ? {} : { room: open.room })} onClose={() => setOpen(null)} /> : null}
          {open !== null && typeof open === "object" && "closure" in open ? <ClosureSheet port={port} house={d.house} closure={open.closure} onClose={() => setOpen(null)} /> : null}
          {open === "holidays" ? <Holidays port={port} closures={d.closures} onClose={() => setOpen(null)} /> : null}
        </>
      ) : null}
    </Page>
  );
}

function RoomWeek({ room, d, onOpen, onAdd }: { room: Row; d: Week; onOpen: (slot: Row) => void; onAdd: () => void }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const id = String(room["id"]);
  const slots = d.slots.filter((s) => String(s["room_id"]) === id);
  return (
    <Panel title={<><bdi>{str(room["name"])}</bdi> · {nameIn(d.house.places, String(room["location_id"]))}</>} right={<><Chip>{rich("room.places", { n: num(room["places"]) ?? 0 })}</Chip>{yes(room["pick_spot"]) ? <Chip tone="t-acc" icon="layout-grid">{t("room.spots")}</Chip> : null}<Btn small icon="plus" onClick={onAdd}>{t("weekly.add")}</Btn></>}>
      <div className="s-week">
        {DAYS.map((day) => (
          <section key={day} aria-label={dayName(locale, day)}>
            <h3 className="eyebrow">{dayName(locale, day, "short")}</h3>
            {slots.filter((s) => s["weekday"] === day).map((s) => {
              const kind = str(d.house.types.get(String(s["class_type_id"]))?.["kind"]);
              const teacher = nameIn(d.house.teachers, idOf(s["instructor_id"]));
              const title = nameIn(d.house.types, String(s["class_type_id"]));
              const from = String(s["from_on"]).slice(0, 10);
              const until = s["until_on"] == null ? null : String(s["until_on"]).slice(0, 10);
              return (
                <button key={String(s["id"])} type="button" className="s-slot" data-kind={kind ?? undefined} onClick={() => onOpen(s)}>
                  <Mono>{`${String(s["starts"])}–${endOf(String(s["starts"]), num(s["minutes"]) ?? 0)}`}</Mono>
                  <b><bdi>{title}</bdi></b>
                  <span>{teacher === "" ? t("weekly.nobody") : <bdi>{firstName(teacher)}</bdi>} · <Mono>{num(s["places"]) ?? 0}</Mono></span>
                  {from > d.today ? <Chip tone="t-info">{rich("weekly.from", { day: f.day(from) })}</Chip> : null}
                  {until !== null ? <Chip tone="t-warn">{rich("weekly.until", { day: f.day(until) })}</Chip> : null}
                  {idOf(s["instructor_id"]) !== null && d.noPay.has(String(s["instructor_id"])) ? <Chip tone="t-warn">{t("pay.noRule")}</Chip> : null}
                </button>
              );
            })}
          </section>
        ))}
      </div>
    </Panel>
  );
}
