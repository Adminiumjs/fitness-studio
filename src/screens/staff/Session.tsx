/**
 * One class: who is in it and with what, who waits, its spots, and what the desk or a manager does with it. An instructor
 * sees who is coming and marks who came; nobody is added or taken off there.
 */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { SpotGrid } from "../../components/SpotGrid.tsx";
import { Btn, Chip, Icon, IconBtn, Mono, Note } from "../../components/ui.tsx";
import type { Spot } from "../../data/port.ts";
import { idOf, num, spotKindOf, str, yes, type Row } from "../../data/rows.ts";
import { addDays, dayIn } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { Verdict } from "../../staff/desk.ts";
import { firstName, houseOf, isPast, klassOf, nameIn, rowsFor, setting, TAKES, unsignedOf, type House, type Klass } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Cols, Done, Kpi, Kpis, None, Panel, Pending, Person, Problem, Stack, Table, Waits } from "../../staff/parts.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { usePress, useRead } from "../../staff/read.ts";
import { AddPerson } from "./session/AddPerson.tsx";
import { BookingSheet } from "./session/BookingSheet.tsx";
import { CancelClass } from "./session/CancelClass.tsx";
import { HeadCount } from "./session/HeadCount.tsx";
import { HealthNote } from "./session/HealthNote.tsx";
import { BookingChip, plansOf, StateChip, useUsed } from "./session/parts.tsx";
import { Substitute } from "./session/Substitute.tsx";

export interface Seat { row: Row; id: string; person: string; name: string; spot: string | null; state: string }
interface Room {
  house: House;
  klass: Klass;
  seats: Seat[];
  /** Cancelled, or let go: below the roster, never on it. */
  gone: Seat[];
  plans: Map<string, string>;
  rules: { version: number; missing: Set<string> } | null;
  list: { id: string; person: string; name: string; at: string; state: string; until: string | null }[];
  verdicts: Map<string, Verdict> | null;
  spots: (Spot & { id: string })[] | null;
  out: { name: string; until: string | null }[];
  shares: string[];
  /** Whom this instructor has not taught before. */
  fresh: Set<string>;
}

async function roomOf(port: StaffPort, id: string): Promise<Room | null> {
  const [house, [found]] = await Promise.all([houseOf(port), port.rows("sessions", { where: [{ column: "id", op: "eq", value: id }] })]);
  if (found === undefined) return null;
  const klass = klassOf(found);
  const day = dayIn(klass.startsAt, port.zone());
  const [bookings, waiting, spots, blocks] = await Promise.all([rowsFor(port, "bookings", "session_id", [id]), rowsFor(port, "waiting_list", "session_id", [id], [{ column: "state", op: "in", value: ["waiting", "offered"] }]), port.rows("spots", { where: [{ column: "room_id", op: "eq", value: klass.roomId }] }), port.rows("spot_blocks")]);
  const people = await rowsFor(port, "people", "id", [...new Set([...bookings, ...waiting].map((b) => String(b["person_id"])))]);
  const name = new Map(people.map((p) => [String(p["id"]), str(p["name"]) ?? ""]));
  const spotName = new Map(spots.map((s) => [String(s["id"]), str(s["name"]) ?? ""]));
  const seat = (row: Row): Seat => ({ row, id: String(row["id"]), person: String(row["person_id"]), name: name.get(String(row["person_id"])) ?? "", spot: spotName.get(idOf(row["spot_id"]) ?? "") ?? null, state: String(row["state"]) });
  const order = (a: Seat, b: Seat) => (a.spot ?? "").localeCompare(b.spot ?? "", "en", { numeric: true }) || a.name.localeCompare(b.name);
  const seats = bookings.filter((b) => TAKES.includes(String(b["state"]))).map(seat).sort(order);
  const instructor = port.me().role === "instructor";
  const [plans, rules, verdicts, shares, before] = await Promise.all([
    plansOf(port, bookings), unsignedOf(port, seats.map((s) => s.person)),
    waiting.length === 0 || !port.desk.open("list") || instructor ? null : port.desk.verdicts(id),
    instructor ? port.desk.shares(id).catch(() => []) : [],
    instructor ? rowsFor(port, "bookings", "person_id", seats.map((s) => s.person), [{ column: "state", op: "eq", value: "attended" }]) : [],
  ]);
  const off = blocks.filter((b) => day >= String(b["from_on"]).slice(0, 10) && (b["until_on"] == null || day <= String(b["until_on"]).slice(0, 10)));
  const back = (spot: string) => { const b = off.find((x) => String(x["spot_id"]) === spot); return b === undefined ? undefined : b["until_on"] == null ? null : addDays(String(b["until_on"]).slice(0, 10), 1); };
  const taken = new Set(seats.map((s) => String(s.row["spot_id"])));
  const picks = yes(house.rooms.get(klass.roomId)?.["pick_spot"]);
  return {
    house, klass, seats, plans, rules, shares, gone: bookings.filter((b) => !TAKES.includes(String(b["state"]))).map(seat).sort(order), verdicts,
    list: [...waiting].sort((a, b) => (num(b["priority"]) ?? 0) - (num(a["priority"]) ?? 0) || String(a["joined_at"]).localeCompare(String(b["joined_at"]))).map((w) => ({ id: String(w["id"]), person: String(w["person_id"]), name: name.get(String(w["person_id"])) ?? "", at: String(w["joined_at"]), state: String(w["state"]), until: str(w["offer_until"]) })),
    spots: !picks ? null : spots.filter((s) => yes(s["active"])).map((s) => { const on = back(String(s["id"])); return { id: String(s["id"]), name: str(s["name"]) ?? "", row: num(s["row"]) ?? 1, col: num(s["col"]) ?? 1, kind: spotKindOf(s["kind"]), state: on !== undefined ? ("off" as const) : taken.has(String(s["id"])) ? ("taken" as const) : ("free" as const), backOn: on ?? null }; }),
    out: !picks ? [] : spots.filter((s) => back(String(s["id"])) !== undefined).map((s) => ({ name: str(s["name"]) ?? "", until: back(String(s["id"])) ?? null })),
    fresh: new Set(seats.map((s) => s.person).filter((p) => !before.some((b) => String(b["person_id"]) === p))),
  };
}

type Open = "walkin" | "add" | "sub" | "cancel" | "count" | { seat: Seat } | { health: Seat } | null;

export default function Session({ port, rest }: ScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const read = useRead(() => roomOf(port, rest ?? ""), [port, rest]);
  const [open, setOpen] = useState<Open>(null);
  const d = read.status === "ready" ? read.value : null;
  const me = port.me();
  const instructor = me.role === "instructor";
  if (d === null) return <Page title={t("s.class")}>{read.status === "ready" ? <Note tone="t-n">{t("err.gone")}</Note> : <Pending read={read} />}</Page>;
  const { house, klass: c } = d;
  const over = isPast(port, c.endsAt);
  const full = c.booked >= c.places;
  const books = me.can("bookings", "create") && c.state === "planned" && !over;
  const changes = me.can("sessions", "update") && !instructor && c.state === "planned";
  const close = () => setOpen(null);
  const teacher = nameIn(house.teachers, c.teacherId);
  const online = d.seats.filter((s) => s.row["channel"] !== undefined && s.row["channel"] !== "desk").length;
  const opens = new Date(Date.parse(c.startsAt) - setting(house, "pass_minutes") * 60_000).toISOString();
  const missed = new Date(Date.parse(c.startsAt) + setting(house, "no_show_minutes") * 60_000).toISOString();
  return (
    <Page
      title={<>{c.title} · {f.day(c.startsAt)} <Mono>{f.span(c.startsAt, c.endsAt)}</Mono></>}
      sub={<>{nameIn(house.rooms, c.roomId)}, {nameIn(house.places, c.placeId)}{teacher === "" ? null : <> · {t(c.sub ? "s.withSub" : "s.with", { name: firstName(teacher) })}</>}{c.level === null ? null : <> · <bdi>{c.level}</bdi></>}</>}
      actions={
        instructor ? (
          <Chip tone="t-acc" icon="id-card">{t("class.yours")}</Chip>
        ) : (
          <>
            {changes ? <Btn small icon="shuffle" onClick={() => setOpen("sub")}>{t("sub.title")}</Btn> : null}
            {changes && !isPast(port, c.startsAt) ? <Btn small icon="calendar-x" onClick={() => setOpen("cancel")}>{t("off.open")}</Btn> : null}
            {books ? <Btn small icon="plus" disabled={full} onClick={() => setOpen("add")}>{t(full ? "add.full" : "add.title")}</Btn> : null}
            {books ? <Btn small kind="primary" icon="user-plus" disabled={full} onClick={() => setOpen("walkin")}>{t(full ? "walkin.full" : "walkin.title")}</Btn> : null}
          </>
        )
      }
    >
      {c.state === "cancelled" ? (
        <Note tone="t-danger" icon="calendar-x">
          <b>{t("class.cancelledBy")}</b>{" "}
          {c.takenBack.at !== null ? rich("class.cancelledWhen", { name: <bdi>{c.takenBack.by ?? ""}</bdi>, when: f.when(c.takenBack.at) }) : null} {t("class.cancelledAll")}
          {c.note !== null ? <blockquote className="s-quote" style={{ marginTop: 8 }}><span className="tiny">{t("off.note")}</span><br /><bdi>{c.note}</bdi></blockquote> : null}
        </Note>
      ) : null}
      {instructor ? null : (
        <Kpis>
          <Kpi label={t("s.booked")} value={`${String(c.booked)} / ${String(c.places)}`} sub={rich("s.byChannel", { online, cap: c.online, desk: c.booked - online })} />
          <Kpi label={t("s.checkedIn")} value={c.came} sub={isPast(port, opens) ? undefined : rich("s.passesFrom", { time: f.time(opens) })} />
          <Kpi label={t("s.waiting")} value={d.list.length} sub={c.listCutoffAt === null ? undefined : rich(isPast(port, c.listCutoffAt) ? "wait.closed" : "wait.closes", { time: f.time(c.listCutoffAt) })} />
          <Kpi label={t("s.freeUntil")} value={c.cancelUntil === null ? "–" : f.time(c.cancelUntil)} sub={c.cancelUntil === null ? undefined : <Mono>{f.day(c.cancelUntil)}</Mono>} />
        </Kpis>
      )}
      <Correction d={d} port={port} onCount={() => setOpen("count")} />
      <Cols wide={instructor ? "1.4fr 1fr" : "1.9fr 1fr"}>
        <Roster d={d} port={port} opens={opens} missed={missed} onSeat={(seat) => setOpen({ seat })} onHealth={(seat) => setOpen({ health: seat })} />
        <Stack>
          {d.spots !== null ? (
            <Panel title={t("s.spots")} right={d.out.map((o) => <Chip key={o.name} icon="circle-minus">{o.until === null ? t("spots.outOpen", { name: o.name }) : t("spots.out", { name: o.name, day: f.day(o.until) })}</Chip>)}>
              <SpotGrid spots={d.spots} chosen={null} room={nameIn(house.rooms, c.roomId)} />
              {instructor ? null : <p className="tiny">{rich(c.online < c.places ? "spots.deskPlace" : "spots.places", { n: c.places, online: c.online })}</p>}
            </Panel>
          ) : null}
          {!instructor && c.listOn ? <WaitingList d={d} port={port} /> : null}
        </Stack>
      </Cols>
      {open === "walkin" || open === "add" ? <AddPerson port={port} house={house} klass={c} walkIn={open === "walkin"} onClose={close} /> : null}
      {open === "sub" ? <Substitute port={port} house={house} klass={c} onClose={close} /> : null}
      {open === "cancel" ? <CancelClass port={port} house={house} classes={[c]} onClose={close} /> : null}
      {open === "count" ? <HeadCount port={port} klass={c} onClose={close} /> : null}
      {open !== null && typeof open === "object" && "seat" in open ? <BookingSheet port={port} klass={c} seat={open.seat} spots={d.spots} onClose={close} /> : null}
      {open !== null && typeof open === "object" && "health" in open ? <HealthNote port={port} klass={c} seat={open.health} onClose={close} /> : null}
    </Page>
  );
}

function Roster({ d, port, opens, missed, onSeat, onHealth }: { d: Room; port: StaffPort; opens: string; missed: string; onSeat: (seat: Seat) => void; onHealth: (seat: Seat) => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const used = useUsed(d.plans);
  const p = usePress();
  const { klass: c, house } = d;
  const instructor = port.me().role === "instructor";
  const live = c.state === "planned" || c.state === "taught";
  const canIn = live && isPast(port, opens);
  const canMiss = live && isPast(port, missed);
  const mark = (seat: Seat, state: "attended" | "no_show") => p.press(async () => {
    if (state === "attended") await port.desk.letIn(seat.id);
    else await port.update("bookings", seat.id, { state });
  });
  const cell = (s: Seat) =>
    s.state === "no_show" ? <BookingChip booking={s.row} /> : s.state === "attended" ? <Done>{str(s.row["came_at"]) === null ? t("booking.attended") : t("roster.inAt", { time: f.time(String(s.row["came_at"])) })}</Done> : s.state === "held" ? <BookingChip booking={s.row} /> : <None />;
  const buttons = (s: Seat) => (
    <span className="row" style={{ gap: 6 }}>
      {live && s.state === "booked" ? (
        <>
          <Btn small disabled={!canIn || p.busy} aria-label={t("roster.checkInWho", { name: s.name })} onClick={() => void mark(s, "attended")}>{t("roster.checkIn")}</Btn>
          <Btn small kind="quiet" disabled={!canMiss || p.busy} aria-label={t("roster.missedWho", { name: s.name })} onClick={() => void mark(s, "no_show")}>{t("roster.missed")}</Btn>
        </>
      ) : live && s.state === "no_show" ? <Btn small disabled={p.busy} aria-label={t("roster.cameWho", { name: s.name })} onClick={() => void mark(s, "attended")}>{t("roster.came")}</Btn>
        : live && s.state === "attended" && canMiss ? <Btn small kind="quiet" disabled={p.busy} aria-label={t("roster.missedWho", { name: s.name })} onClick={() => void mark(s, "no_show")}>{t("roster.notThere")}</Btn> : null}
      {instructor || s.state === "attended" ? null : <IconBtn small kind="quiet" icon="ellipsis" label={t("roster.moreWho", { name: s.name })} onClick={() => onSeat(s)} />}
    </span>
  );
  return (
    <Panel title={t(instructor ? "roster.coming" : "roster.title")} right={<>{instructor ? <Chip>{t("s.nOf", { n: c.booked, of: c.places })}</Chip> : <StateChip klass={c} port={port} />}</>}>
      {c.state === "planned" && !isPast(port, c.startsAt) && d.seats.length > 0 ? <Note icon="clock">{rich("roster.when", { open: f.time(opens), miss: f.time(missed), n: setting(house, "no_show_minutes") })}</Note> : null}
      <Problem error={p.error} />
      {d.seats.length === 0 ? <p className="sub">{t("roster.nobody")}</p> : (
        <Table
          label={t("roster.title")}
          rows={d.seats}
          rowKey={(s) => s.id}
          columns={[
            ...(d.spots === null ? [] : [{ head: t("s.spot"), figure: true, cell: (s: Seat) => s.spot ?? <None /> }]),
            { head: t("s.name"), main: true, cell: (s: Seat) => <Person id={s.person} name={s.name} plain={instructor} sub={instructor ? null : s.row["channel"] === "desk" ? t("roster.byDesk", { name: firstName(str(s.row["made_by"]) ?? "") }) : yes(s.row["promoted"]) ? t("roster.promoted") : null} /> },
            ...(instructor
              ? [{ head: t("roster.first"), cell: (s: Seat) => (d.fresh.has(s.person) ? <Chip tone="t-acc">{t("roster.firstWithYou")}</Chip> : null) }, ...(d.shares.length > 0 ? [{ head: t("shared.title"), cell: (s: Seat) => (d.shares.includes(s.person) ? <Btn small icon="file-text" onClick={() => onHealth(s)}>{t("shared.title")}</Btn> : null) }] : [])]
              : [{ head: t("roster.uses"), cell: (s: Seat) => <bdi>{used(s.row)}</bdi> }, ...(d.rules === null ? [] : [{ head: t("signed.title"), cell: (s: Seat) => (d.rules!.missing.has(s.person) ? <Chip tone="t-warn" icon="scroll-text">{t("signed.notSigned", { n: d.rules!.version })}</Chip> : <Done>{`v${String(d.rules!.version)}`}</Done>) }])]),
            { head: t("s.checkedIn"), cell },
            ...(live ? [{ head: "", cell: buttons }] : []),
          ]}
        />
      )}
      {d.seats.some((s) => s.state === "no_show") ? <p className="tiny">{t("roster.missedStays")}</p> : null}
      {instructor ? <p className="tiny">{t("roster.deskAdds")}</p> : null}
      {!instructor && d.gone.length > 0 ? (
        <details>
          <summary className="tiny" style={{ cursor: "pointer" }}>{t("roster.gone", { n: d.gone.length })}</summary>
          <ul className="col" style={{ gap: 6, marginTop: 8 }}>
            {d.gone.map((s) => <li key={s.id} className="row" style={{ gap: 10 }}><Person id={s.person} name={s.name} /><BookingChip booking={s.row} />{yes(s.row["refilled"]) ? <span className="tiny">{t("roster.refilled")}</span> : null}</li>)}
          </ul>
        </details>
      ) : null}
    </Panel>
  );
}

function WaitingList({ d, port }: { d: Room; port: StaffPort }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const { klass: c, house } = d;
  const shut = isPast(port, c.listCutoffAt);
  const cutoff = c.listCutoffAt === null ? "" : f.time(c.listCutoffAt);
  return (
    <Panel title={t("wait.title")} right={<Chip tone={d.list.length > 0 ? "t-warn" : "t-n"}>{t("wait.n", { n: d.list.length })}</Chip>}>
      {d.list.length === 0 ? <p className="sub">{t("wait.nobody")}</p> : null}
      {d.list.length > 0 && !port.desk.open("list") ? <Waits door="list" /> : null}
      <ol>
        {d.list.map((w, i) => {
          const v = d.verdicts?.get(w.id);
          return (
            <li key={w.id} className="s-line">
              <Mono>{i + 1}</Mono>
              <div className="grow">
                <Person id={w.person} name={w.name} sub={rich("wait.joined", { when: f.when(w.at) })} />
                {w.state === "offered" && w.until !== null ? <div className="tiny">{rich("needs.offerUntil", { time: f.time(w.until) })}</div> : v === undefined || shut ? null : (
                  <div className="tiny">
                    {v.holds === null ? t("wait.holdsNothing") : rich(v.holds.left === null ? "wait.holds" : "wait.holdsLeft", { name: <bdi>{v.holds.name}</bdi>, n: v.holds.left ?? 0 })}{" "}
                    {v.then === "booked" ? rich("wait.booked", { time: cutoff }) : v.then === "offered" ? rich("wait.offered", { n: setting(house, "claim_minutes") }) : rich("wait.passed", { n: setting(house, "claim_minutes"), time: cutoff })}
                  </div>
                )}
              </div>
              {v === undefined || shut ? null : <Chip tone={v.then === "booked" ? "t-pos" : "t-n"}>{t(v.then === "booked" ? "wait.eligible" : v.holds === null ? "wait.nothing" : "wait.notYet")}</Chip>}
            </li>
          );
        })}
      </ol>
      {c.listCutoffAt !== null ? <p className="tiny">{rich(shut ? "wait.wasClosed" : "wait.note", { when: f.when(c.listCutoffAt), n: setting(house, "promoted_free_minutes") })}</p> : null}
    </Panel>
  );
}

/** After the class: how many came, until when that can be put right, and what it pays whoever may read that. */
function Correction({ d, port, onCount }: { d: Room; port: StaffPort; onCount: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const c = d.klass;
  if (c.state !== "taught" && c.state !== "settled" && !(c.state === "planned" && isPast(port, c.startsAt))) return null;
  const canCount = c.state !== "settled" && port.me().can("sessions", "update");
  return (
    <Panel title={t("count.title")} right={<StateChip klass={c} port={port} />}>
      <div className="row wrap" style={{ gap: 28, alignItems: "flex-end" }}>
        <Kpi label={t("count.people")} value={c.heads} sub={c.counted !== null && c.counted !== c.came ? rich("count.byHand", { n: c.came }) : undefined} />
        {c.pay !== null ? <Kpi label={t("count.pay")} value={f.money(c.pay)} /> : null}
        <span className="grow" />
        {canCount ? <Btn small icon={c.state === "planned" ? "check" : "pencil"} kind={c.state === "planned" ? "primary" : "plain"} onClick={onCount}>{t(c.state === "planned" ? "taught.mark" : "count.correct")}</Btn> : null}
      </div>
      {c.state === "taught" && c.settlesAt !== null ? <Note tone="t-warn" icon="hourglass">{rich("count.until", { when: f.when(c.settlesAt) })}</Note> : null}
      {c.state === "settled" ? <p className="tiny"><Icon name="lock" size={13} style={{ display: "inline-block", verticalAlign: "-2px" }} /> {t("count.settled")}</p> : null}
    </Panel>
  );
}
