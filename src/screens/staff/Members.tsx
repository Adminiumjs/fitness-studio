/**
 * The people of the studio, as far as this person sees them: home at one of their locations, or booked there. The owner has
 * two more lists here, of what waits for them alone: requests to end a contract for a serious reason, and withdrawals sent
 * without signing in.
 */
import { useState, type FormEvent } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Btn, Chip, IconBtn, Mono, Note, TextField } from "../../components/ui.tsx";
import { str, type Row } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { DoorWaits, type HeldPack } from "../../staff/desk.ts";
import { houseOf, lapsedOf, nameIn, todayOf, type House } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { None, Panel, Pending, Person, Problem, Select, Table } from "../../staff/parts.tsx";
import { isBlocked, isRunning, membershipOf, packGood, pausedUntil, type Membership } from "../../staff/people.ts";
import type { StaffPort } from "../../staff/port.ts";
import { usePress, useRead } from "../../staff/read.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { AddPersonSheet } from "./members/AddPersonSheet.tsx";
import { Notices } from "./members/Notices.tsx";
import { Requests } from "./members/Requests.tsx";

const LISTS = ["all", "lapsed", "blocked", "scheduled", "owes"] as const;
type List = (typeof LISTS)[number];
const PAGE = 20;

interface Who { id: string; row: Row; name: string; home: string | null; memberships: Membership[]; packs: HeldPack[]; last: string | null; feeWaits: boolean; owes: boolean; paused: string | null; asks: boolean }
interface Book { house: House; people: Who[]; lapsed: Set<string>; requests: number; notices: number }

async function bookOf(port: StaffPort, dayOf: (m: string) => string): Promise<Book> {
  const owner = port.me().role === "owner";
  const [house, people, memberships, plans, visits, fees, owed, pauses, requests, notices] = await Promise.all([
    houseOf(port), port.rows("people"), port.rows("memberships"), port.rows("membership_plans"), port.desk.lastVisits(), port.rows("fees", { where: [{ column: "state", op: "in", value: ["waiting", "unpaid"] }, { column: "still_charged", op: "eq", value: 1 }] }), port.rows("owed", { where: [{ column: "state", op: "eq", value: "unpaid" }] }), port.rows("pauses", { where: [{ column: "state", op: "eq", value: "running" }] }),
    owner ? port.desk.requests().catch(() => []) : [], owner ? port.rows("withdrawal_notices", { where: [{ column: "checked", op: "eq", value: false }] }) : [],
  ]);
  const packs = await port.desk.packs(people.map((p) => String(p["id"])));
  const plan = new Map(plans.map((p) => [String(p["id"]), p]));
  const held = memberships.map((m) => membershipOf(m, plan, dayOf)).filter(isRunning);
  const today = todayOf(port);
  const open = new Set(requests.filter((r) => r.state === "open").map((r) => r.member));
  return {
    house, lapsed: new Set(lapsedOf(port, visits, people).map((p) => String(p["id"]))), requests: open.size, notices: notices.length,
    people: people.map((row) => {
      const id = String(row["id"]);
      const mine = held.filter((m) => m.person === id);
      return {
        id, row, name: str(row["name"]) ?? "", home: str(row["home_location_id"]), memberships: mine, packs: packs.filter((p) => (p.forPerson ?? p.holder) === id && packGood(p, today)), last: visits.get(id) ?? null,
        feeWaits: fees.some((x) => x["payer_id"] === row["id"] && x["state"] === "waiting"), owes: owed.some((x) => x["person_id"] === row["id"]) || fees.some((x) => x["payer_id"] === row["id"] && x["state"] === "unpaid"), paused: mine.map((m) => pausedUntil(pauses, m.id, port)).find((x) => x !== null) ?? null, asks: mine.some((m) => open.has(m.id)),
      };
    }).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export default function Members({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const { place } = useStaff((s) => s);
  const owner = port.me().role === "owner";
  const read = useRead(() => bookOf(port, f.dayOf), [port]);
  const [adding, setAdding] = useState(false);
  const d = read.status === "ready" ? read.value : null;
  const list: List = LISTS.find((l) => l === rest) ?? "all";
  if (owner && rest === "requests") return <Requests port={port} />;
  if (owner && rest === "withdrawals") return <Notices port={port} />;
  return (
    <Page
      title={t("staffnav.members")}
      sub={t(place === null ? "people.subAll" : "people.sub")}
      actions={
        <>
          {owner && d !== null ? <><Btn small icon="file-text" onClick={() => goStaff("members", "requests")}>{t("people.requests", { n: d.requests })}</Btn><Btn small icon="undo-2" onClick={() => goStaff("members", "withdrawals")}>{t("people.withdrawals", { n: d.notices })}</Btn></> : null}
          {port.me().can("people", "create") ? <Btn small kind="primary" icon="user-plus" onClick={() => setAdding(true)}>{t("people.add")}</Btn> : null}
        </>
      }
    >
      <Pending read={read} />
      {d !== null ? <ListPanel key={list} port={port} d={d} list={list} place={place} /> : null}
      {adding && d !== null ? <AddPersonSheet port={port} onClose={(id) => { setAdding(false); if (id !== null) goStaff("member", id); }} /> : null}
    </Page>
  );
}

function ListPanel({ port, d, list, place }: { port: StaffPort; d: Book; list: List; place: string | null }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [query, setQuery] = useState("");
  const [holds, setHolds] = useState("any");
  const [page, setPage] = useState(0);
  const [far, setFar] = useState<{ name: string; home: string | null } | "none" | "waits" | null>(null);
  const p = usePress();
  const words = query.trim().toLowerCase();
  const exact = words.includes("@");
  // Home here, or booked here: the second is already what a manager and a desk may read at all.
  const here = d.people.filter((w) => place === null || w.home === place || port.me().role !== "owner");
  // What somebody holds is their own location's to show: never "nothing" for what this person may not read.
  const mine = new Set(useStaff((s) => s.places).map((x) => x.id));
  const elsewhere = (w: Who) => w.memberships.length + w.packs.length === 0 && w.home !== null && !mine.has(w.home);
  const starts = (w: Who) => w.memberships.find((m) => m.status === "scheduled");
  const IN: Record<List, (w: Who) => boolean> = { all: () => true, lapsed: (w) => d.lapsed.has(w.id) && (place === null || w.home === place), blocked: (w) => isBlocked(port, w.row), scheduled: (w) => starts(w) !== undefined, owes: (w) => w.owes };
  const found = here.filter(IN[list]).filter((w) => holds === "any" || (holds === "membership" ? w.memberships.length > 0 : holds === "pack" ? w.packs.length > 0 : w.memberships.length + w.packs.length === 0 && !elsewhere(w))).filter((w) => words === "" || w.name.toLowerCase().includes(words) || str(w.row["email"])?.toLowerCase() === words);
  const shown = found.slice(page * PAGE, page * PAGE + PAGE);
  const search = (e: FormEvent) => {
    e.preventDefault();
    if (!exact || found.length > 0) return;
    void p.press(async () => {
      setFar(await port.desk.find(words).then((one) => one ?? ("none" as const), (error: unknown) => { if (error instanceof DoorWaits) return "waits" as const; throw error; }));
    });
  };
  const flags = (w: Who) => {
    const out = [];
    if (isBlocked(port, w.row)) out.push(<Chip key="b" tone="t-danger" icon="ban">{rich("people.blockedUntil", { day: f.day(String(w.row["blocked_until"])) })}</Chip>);
    if (w.owes) out.push(<Chip key="o" tone="t-danger" icon="credit-card">{t("people.owes")}</Chip>);
    const later = starts(w);
    if (later !== undefined && later.startsOn !== null) out.push(<Chip key="s" tone="t-info" icon="calendar-check">{rich("people.startsOn", { day: f.day(later.startsOn) })}</Chip>);
    if (w.paused !== null) out.push(<Chip key="p" icon="circle-pause">{rich("people.pausedUntil", { day: f.day(w.paused) })}</Chip>);
    const ends = w.memberships.find((m) => m.status === "ending");
    if (ends?.paidThrough != null) out.push(<Chip key="e">{rich("people.ends", { day: f.day(ends.paidThrough) })}</Chip>);
    if (w.asks) out.push(<Chip key="r" tone="t-info" icon="file-text">{t("people.asks")}</Chip>);
    if (w.feeWaits) out.push(<Chip key="f" tone="t-warn" icon="hourglass">{t("people.feeWaits")}</Chip>);
    return out.length === 0 ? null : <span className="row wrap" style={{ gap: 4 }}>{out}</span>;
  };
  return (
    <Panel>
      <form className="row wrap" style={{ gap: 8, alignItems: "flex-end" }} onSubmit={search} role="search">
        <div style={{ flex: "1 1 240px", maxWidth: 340 }}><TextField label={t("people.search")} type="search" value={query} autoComplete="off" onChange={(e) => { setQuery(e.target.value); setPage(0); setFar(null); }} /></div>
        <div style={{ flex: "0 1 180px" }}><Select label={t("people.holds")} value={holds} options={["any", "membership", "pack", "nothing"].map((v) => ({ value: v, label: t(v === "any" ? "people.anything" : v === "membership" ? "people.aMembership" : v === "pack" ? "people.aPack" : "s.nothing") }))} onChange={(v) => { setHolds(v); setPage(0); }} /></div>
        <div className="row wrap" role="group" aria-label={t("people.lists")} style={{ gap: 6 }}>
          {LISTS.map((l) => <Btn key={l} small aria-pressed={l === list} onClick={() => goStaff("members", l === "all" ? null : l)}>{t(`people.list.${l}`)} <Mono>{here.filter(IN[l]).length}</Mono></Btn>)}
        </div>
      </form>
      {exact && found.length === 0 ? (
        far === null ? <div className="row wrap"><p className="sub">{t("people.notHere")}</p><Btn small busy={p.busy} onClick={(e) => search(e as unknown as FormEvent)}>{t("people.searchAll")}</Btn></div>
          : far === "waits" ? <Note tone="t-n" icon="clock" live>{t("people.cantLook")}</Note>
          : far === "none" ? <Note tone="t-n" live>{t("refusal.nobody")}</Note>
            : <Note live><b><bdi>{far.name}</bdi></b>{far.home === null ? null : <> · {t("find.home", { place: nameIn(d.house.places, far.home) })}</>}<br />{t("people.elsewhere")}</Note>
      ) : null}
      <Problem error={p.error} />
      {found.length === 0 && !exact ? <p className="sub" role="status">{t(list === "owes" && words === "" ? "people.nobodyOwes" : "people.none")}</p> : null}
      {shown.length > 0 ? (
        <Table label={t("staffnav.members")} rows={shown} rowKey={(w) => w.id} columns={[
          { head: t("s.name"), main: true, cell: (w) => <Person id={w.id} name={w.name} /> },
          { head: t("people.home"), cell: (w) => (w.home === null ? <None /> : nameIn(d.house.places, w.home)) },
          { head: t("people.holds"), cell: (w) => (elsewhere(w) ? <span className="tiny">{t("people.kept", { place: nameIn(d.house.places, w.home) })}</span> : w.memberships.length + w.packs.length === 0 ? <span className="tiny">{t("s.nothing")}</span> : <bdi>{[...w.memberships.map((m) => m.plan), ...w.packs.map((x) => (x.left === null ? x.name : `${x.name} (${t("way.leftN", { n: x.left })})`))].join(" + ")}</bdi>) },
          { head: t("people.last"), cell: (w) => (w.last === null ? <span className="tiny">{t("people.never")}</span> : <Mono>{f.day(w.last)}</Mono>) },
          { head: "", cell: flags },
        ]} />
      ) : null}
      {found.length > PAGE ? (
        <div className="row">
          <span className="tiny grow" role="status">{rich("people.range", { from: page * PAGE + 1, to: Math.min(found.length, (page + 1) * PAGE), of: found.length })}</span>
          <IconBtn small icon="chevron-left" label={t("people.before")} disabled={page === 0} onClick={() => setPage(page - 1)} />
          <IconBtn small icon="chevron-right" label={t("people.after")} disabled={(page + 1) * PAGE >= found.length} onClick={() => setPage(page + 1)} />
        </div>
      ) : null}
    </Panel>
  );
}
