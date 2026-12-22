/** One person: what they hold, when they came, marks and flat fees, the rules they signed, their family, and the studio's notes. */
import { useState, type FormEvent } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Avatar, Btn, Chip, Icon, IconBtn, Mono, Note, type Tone } from "../../components/ui.tsx";
import { State } from "../../components/States.tsx";
import { idOf, num, str, type Row } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { HeldPack, MemberPanel } from "../../staff/desk.ts";
import { underAge, yearsOn } from "../../lib/age.ts";
import { firstName, houseOf, nameIn, rowsFor, setting, todayOf, type House } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Cols, Done, Item, Link, None, Panel, Pending, Problem, Stack, Table, TextArea } from "../../staff/parts.tsx";
import { isBlocked, isRunning, membershipOf, pausedUntil, type Membership } from "../../staff/people.ts";
import type { StaffPort } from "../../staff/port.ts";
import { usePress, useRead } from "../../staff/read.ts";
import { goStaff, tell, useStaff } from "../../staff/state.ts";
import { AddPersonSheet } from "./members/AddPersonSheet.tsx";
import { AddChild } from "./members/AddChild.tsx";
import { LiftBlock } from "./members/LiftBlock.tsx";
import { MembershipSheet, type Doing } from "./members/MembershipSheet.tsx";
import { PrivateSheet } from "./members/PrivateSheet.tsx";
import { PurchaseLink } from "./members/PurchaseLink.tsx";
import { WaiveFee, type FeeView } from "./members/WaiveFee.tsx";
import { HealthNote } from "./session/HealthNote.tsx";
import { BookingChip, plansOf, useUsed } from "./session/parts.tsx";

export interface Rec {
  house: House;
  person: Row;
  name: string;
  /** The person and the children they stand for. */
  family: { link: Row; child: Row }[];
  guardians: Row[];
  names: Map<string, string>;
  memberships: Membership[];
  panels: Map<string, MemberPanel | null>;
  pauses: Row[];
  packs: HeldPack[];
  /** Packs whose payment came back: void, and their order is over. */
  cameBack: { id: string; name: string }[];
  bookings: Row[];
  plans: Map<string, string>;
  spots: Map<string, string>;
  strikes: Row[];
  fees: Row[];
  owed: Row[];
  rules: { version: number; signatures: Row[] };
  notes: Row[];
  /** Who of these people wrote health answers the reader may open. */
  shares: string[];
  last: string | null;
}

async function recordOf(port: StaffPort, id: string, dayOf: (m: string) => string): Promise<Rec | null> {
  const [house, [person], links, planRows] = await Promise.all([houseOf(port), port.rows("people", { where: [{ column: "id", op: "eq", value: id }] }), port.rows("guardian_links"), port.rows("membership_plans")]);
  if (person === undefined) return null;
  const mine = links.filter((l) => String(l["guardian_id"]) === id && l["state"] !== "ended");
  const kids = await rowsFor(port, "people", "id", mine.map((l) => String(l["child_id"])));
  const all = [id, ...kids.map((k) => String(k["id"]))];
  const plan = new Map(planRows.map((p) => [String(p["id"]), p]));
  const [asMember, asPayer, bookings, strikes, fees, owed, [current], signatures, notes, packs, spots, returned, shares] = await Promise.all([
    port.rows("memberships", { where: [{ column: "person_id", op: "eq", value: id }] }), port.rows("memberships", { where: [{ column: "payer_id", op: "eq", value: id }] }), rowsFor(port, "bookings", "person_id", all), port.rows("strikes", { where: [{ column: "person_id", op: "eq", value: id }] }),
    port.rows("fees", { where: [{ column: "payer_id", op: "eq", value: id }] }), port.rows("owed", { where: [{ column: "person_id", op: "eq", value: id }, { column: "state", op: "eq", value: "unpaid" }] }), port.rows("house_rules", { where: [{ column: "state", op: "eq", value: "current" }] }),
    rowsFor(port, "rule_signatures", "person_id", all), port.rows("notes", { where: [{ column: "person_id", op: "eq", value: id }] }), port.desk.packs([id]), port.rows("spots"), port.rows("orders", { where: [{ column: "person_id", op: "eq", value: id }, { column: "state", op: "eq", value: "returned" }] }), port.desk.shares(null).catch((): string[] => []),
  ]);
  const memberships = [...asMember, ...asPayer.filter((m) => !asMember.some((x) => x["id"] === m["id"]))].map((m) => membershipOf(m, plan, dayOf)).sort((a, b) => Number(isRunning(b)) - Number(isRunning(a)) || b.joinedAt.localeCompare(a.joinedAt));
  const [panels, pauses, lines, others] = await Promise.all([
    Promise.all(memberships.map(async (m) => [m.id, await port.desk.panel(m.id)] as const)), rowsFor(port, "pauses", "membership_id", memberships.map((m) => m.id)), rowsFor(port, "order_lines", "order_id", returned.map((o) => String(o["id"]))),
    rowsFor(port, "people", "id", [...new Set([...memberships.flatMap((m) => [m.person, m.payer]), ...packs.flatMap((p) => [p.holder, p.forPerson])].filter((x): x is string => x !== null && !all.includes(x)))]),
  ]);
  return {
    house, person, name: str(person["name"]) ?? "", family: mine.flatMap((link) => { const child = kids.find((k) => String(k["id"]) === String(link["child_id"])); return child === undefined ? [] : [{ link, child }]; }), guardians: links.filter((l) => String(l["child_id"]) === id && l["state"] !== "ended"),
    names: new Map([person, ...kids, ...others].map((p) => [String(p["id"]), str(p["name"]) ?? ""])), memberships, panels: new Map(panels), pauses, packs, cameBack: lines.filter((l) => l["kind"] === "pack").map((l) => ({ id: String(l["id"]), name: str(l["name"]) ?? "" })), bookings: bookings.sort((a, b) => String(b["starts_at"]).localeCompare(String(a["starts_at"]))), plans: await plansOf(port, bookings), spots: new Map(spots.map((s) => [String(s["id"]), str(s["name"]) ?? ""])),
    strikes: strikes.sort((a, b) => String(b["created_at"]).localeCompare(String(a["created_at"]))), fees: fees.filter((x) => x["state"] !== "waiting" || num(x["still_charged"]) !== 0).sort((a, b) => String(b["class_at"]).localeCompare(String(a["class_at"]))), owed, rules: { version: num(current?.["version"]) ?? 0, signatures }, notes: notes.sort((a, b) => String(b["created_at"]).localeCompare(String(a["created_at"]))),
    shares: all.filter((x) => shares.includes(x)),
    last: bookings.filter((b) => b["state"] === "attended" && String(b["person_id"]) === id).map((b) => String(b["starts_at"])).sort().at(-1) ?? (await port.desk.lastVisits()).get(id) ?? null,
  };
}

type Open = { health: string } | "details" | "child" | "private" | "link" | "lift" | { fee: FeeView } | { membership: Membership; doing: Doing } | null;

export default function Member({ port, rest }: ScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const read = useRead(() => recordOf(port, rest ?? "", f.dayOf), [port, rest]);
  const [open, setOpen] = useState<Open>(null);
  const d = read.status === "ready" ? read.value : null;
  if (d === null) return <Page title={t("staffnav.members")}>{read.status === "ready" ? <Note tone="t-n">{t("err.gone")}</Note> : <Pending read={read} />}</Page>;
  const { person, house } = d;
  const id = String(person["id"]);
  const close = () => setOpen(null);
  const me = port.me();
  const blocked = isBlocked(port, person);
  const minor = underAge(str(person["born_on"]), todayOf(port), setting(house, "age_of_majority"));
  const kids = d.family.map((x) => String(x.child["id"]));
  const people = [id, ...kids];
  const minority = minor ? t("rec.minor") : null;
  return (
    <Page
      title={<bdi>{d.name}</bdi>}
      sub={t(d.family.length > 0 ? "rec.guardian" : "rec.sub")}
      actions={
        <>
          <Btn small icon="chevron-left" onClick={() => goStaff("members")}>{t("staffnav.members")}</Btn>
          {me.can("sessions", "create") ? <Btn small icon="user-round-check" onClick={() => setOpen("private")}>{t("private.title")}</Btn> : null}
          {me.can("orders", "create") && !minor ? <Btn small icon="link" onClick={() => setOpen("link")}>{t("buylink.title")}</Btn> : null}
        </>
      }
    >
      <div className="row wrap" style={{ gap: 14 }}>
        <Avatar name={d.name} size={52} />
        <div className="grow" style={{ minWidth: 0 }}>
          <h2 className="h2"><bdi>{d.name}</bdi></h2>
          <div className="tiny">
            {[str(person["home_location_id"]) === null ? null : t("find.home", { place: nameIn(house.places, String(person["home_location_id"])) }), minority].filter((x) => x !== null).join(" · ")} · <bdi>{str(person["email"]) ?? t("rec.noEmail")}</bdi>{str(person["phone"]) === null ? null : <> · <Mono>{str(person["phone"])}</Mono></>}{d.last === null ? null : <> · {rich("rec.last", { day: f.day(d.last) })}</>}
          </div>
        </div>
        {me.can("people", "update") ? <IconBtn small icon="pencil" label={t("s.edit", { name: d.name })} onClick={() => setOpen("details")} /> : null}
      </div>
      {blocked ? <State tone="t-danger" icon="ban" title={rich("people.blockedUntil", { day: f.day(String(person["blocked_until"])) })} action={me.can("strikes", "update") ? <Btn small kind="primary" icon="lock-open" onClick={() => setOpen("lift")}>{t("lift.title")}</Btn> : undefined}>{t("needs.blockedSub", { n: setting(house, "strikes_count"), days: setting(house, "strikes_days") })}</State> : null}
      {d.owed.map((o) => <State key={String(o["id"])} tone="t-danger" icon="credit-card" title={rich("no.owes", { amount: f.money(num(o["due"]) ?? 0) })}>{rich("rec.owedSub", { had: f.money(num(o["had"]) ?? 0), charge: f.money(num(o["bank_charge"]) ?? 0) })} {t("needs.owedSub")}</State>)}
      <Cols wide="1.25fr 1fr">
        <Stack>
          {d.family.length > 0 ? <Family d={d} port={port} onAdd={() => setOpen("child")} /> : null}
          <Memberships d={d} port={port} onDo={(membership, doing) => setOpen({ membership, doing })} />
          <Bookings d={d} people={people} />
          <Packs d={d} port={port} />
        </Stack>
        <Stack>
          <Strikes d={d} />
          <Fees d={d} port={port} onWaive={(fee) => setOpen({ fee })} />
          <Panel title={t("signed.title")}>
            <Table label={t("signed.title")} rows={people} rowKey={(p) => p} columns={[
              { head: t("rec.who"), main: true, cell: (p) => <bdi>{firstName(d.names.get(p) ?? "")}</bdi> },
              { head: t("rec.signed"), cell: (p) => {
                const s = d.rules.signatures.filter((x) => String(x["person_id"]) === p).sort((a, b) => (num(b["version"]) ?? 0) - (num(a["version"]) ?? 0))[0];
                if (s === undefined) return <Chip tone="t-warn">{t("rec.unsigned")}</Chip>;
                return <>{num(s["version"]) === d.rules.version ? <Done>{`v${String(d.rules.version)}`}</Done> : <Chip tone="t-warn">{t("signed.notSigned", { n: d.rules.version })}</Chip>}<span className="tiny" style={{ display: "block" }}>{t(s["where"] === "kiosk" ? "rec.onTablet" : s["where"] === "online" ? "rec.online" : "rec.atDesk")} <Mono>{f.when(String(s["signed_at"]))}</Mono></span></>;
              } },
              { head: t("rec.typed"), cell: (p) => { const s = d.rules.signatures.filter((x) => String(x["person_id"]) === p).sort((a, b) => (num(b["version"]) ?? 0) - (num(a["version"]) ?? 0))[0]; return s === undefined ? <None /> : <><bdi>{str(s["typed_name"])}</bdi>{idOf(s["given_by_id"]) === null ? null : <span className="tiny" style={{ display: "block" }}>{t("rec.asGuardian")}</span>}</>; } },
            ]} />
          </Panel>
          {d.shares.length === 0 ? null : (
            <Panel title={t("shared.title")}>
              {d.shares.map((x) => <div key={x} className="row"><bdi className="grow">{d.names.get(x)}</bdi><Btn small icon="file-text" aria-label={t("shared.openWho", { name: d.names.get(x) ?? "" })} onClick={() => setOpen({ health: x })}>{t("shared.open")}</Btn></div>)}
              <p className="tiny">{t("shared.logged")}</p>
            </Panel>
          )}
          {d.family.length === 0 ? <Family d={d} port={port} onAdd={() => setOpen("child")} /> : null}
          <Notes d={d} port={port} />
        </Stack>
      </Cols>
      {open !== null && typeof open === "object" && "health" in open ? <HealthNote port={port} session={null} person={{ id: open.health, name: d.names.get(open.health) ?? "" }} onClose={close} /> : null}
      {open === "details" ? <AddPersonSheet port={port} person={person} onClose={close} /> : null}
      {open === "child" ? <AddChild port={port} guardian={person} onClose={close} /> : null}
      {open === "private" ? <PrivateSheet port={port} house={house} person={{ id, name: d.name }} onClose={close} /> : null}
      {open === "link" ? <PurchaseLink port={port} person={{ id, name: d.name, email: str(person["email"]) }} onClose={close} /> : null}
      {open === "lift" ? <LiftBlock port={port} house={house} person={person} strikes={d.strikes} onClose={close} /> : null}
      {open !== null && typeof open === "object" && "fee" in open ? <WaiveFee port={port} fee={open.fee} onClose={(done) => { close(); if (done) tell(t("waive.done")); }} /> : null}
      {open !== null && typeof open === "object" && "doing" in open ? <MembershipSheet port={port} membership={open.membership} panel={d.panels.get(open.membership.id) ?? null} doing={open.doing} email={open.membership.payer === null || open.membership.payer === id ? str(person["email"]) : null} onClose={close} /> : null}
    </Page>
  );
}

const STATUS: Record<string, Tone> = { pending: "t-info", trial: "t-info", active: "t-pos", past_due: "t-warn", lapsed: "t-danger", paused: "t-n", ending: "t-warn", ended: "t-n", scheduled: "t-info" };
const SERVICES: Record<string, string> = { stripe: "Stripe", paypal: "PayPal", gocardless: "GoCardless", square: "Square" };

function Memberships({ d, port, onDo }: { d: Rec; port: StaffPort; onDo: (m: Membership, doing: Doing) => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const owner = port.me().role === "owner";
  const id = String(d.person["id"]);
  const home = str(d.person["home_location_id"]);
  const mine = useStaff((s) => s.places).some((x) => x.id === home);
  return (
    <Panel title={t("mship.title")}>
      {d.memberships.length > 0 ? null : home !== null && !mine ? <p className="sub">{t("mship.elsewhere", { place: nameIn(d.house.places, home) })}</p> : <p className="sub">{t("mship.none")}</p>}
      {d.memberships.map((m) => {
        const panel = d.panels.get(m.id) ?? null;
        const acts = panel?.actions ?? [];
        const pause = pausedUntil(d.pauses, m.id, port);
        const other = m.person !== id ? t("mship.for", { name: firstName(d.names.get(m.person) ?? "") }) : m.payer !== null && m.payer !== id ? t("mship.paidBy", { name: firstName(d.names.get(m.payer) ?? "") }) : null;
        return (
          <div key={m.id} className="card pad-s col" style={{ gap: 8, boxShadow: "none" }}>
            <div className="row wrap"><b className="grow"><bdi>{m.plan}</bdi>{other === null ? null : <> · {other}</>}</b><Chip tone={STATUS[m.status] ?? "t-n"}>{m.status === "scheduled" && m.startsOn !== null ? rich("people.startsOn", { day: f.day(m.startsOn) }) : pause !== null ? rich("people.pausedUntil", { day: f.day(pause) }) : t(`mship.status.${m.status in STATUS ? m.status : "pending"}` as MessageKey)}</Chip></div>
            <div className="tiny">
              <Mono>{f.money(m.price)}</Mono> {t(`mship.per.${["day", "week", "month", "year"].includes(m.period) ? m.period : "month"}` as MessageKey)} · {rich("mship.since", { day: f.day(m.startsOn ?? m.joinedAt) })} · {m.minimumEnds === null ? t("mship.noMinimum") : rich("mship.minimum", { day: f.date(m.minimumEnds) })}
              {m.paidThrough === null || m.status === "ending" ? null : <> · {rich("mship.paidTo", { day: f.day(m.paidThrough) })}</>}{panel?.provider == null ? null : <> · {SERVICES[panel.provider] ?? panel.provider}</>}
            </div>
            {m.status === "ending" ? <Note icon="calendar-x">{panel?.cancelReceivedAt == null ? null : <>{rich("mship.cancelled", { when: f.when(panel.cancelReceivedAt) })} </>}{(panel?.endsAt ?? m.paidThrough) === null ? null : rich("mship.endsOn", { day: f.dayYear((panel?.endsAt ?? m.paidThrough)!) })}</Note> : null}
            {m.nextPlan === null ? null : <Note icon="repeat">{rich("mship.next", { plan: <bdi>{m.nextPlan}</bdi> })}</Note>}
            {panel?.waiting === true ? <Note icon="file-text">{t(owner ? "mship.asksOwner" : "mship.asks")} {owner ? <Link view="members" rest="requests">{t("needs.openRequests")}</Link> : null}</Note> : null}
            {panel?.offer != null && panel.offer.acceptedAt === null ? <Note icon="tag">{rich("mship.offer", { from: f.money(panel.offer.previous), to: f.money(panel.offer.amount), day: f.day(panel.offer.from) })}</Note> : null}
            {acts.length > 0 ? (
              <div className="row wrap" style={{ gap: 6 }}>
                {acts.includes("pause") ? <Btn small icon="circle-pause" onClick={() => onDo(m, "pause")}>{t("mship.pause")}</Btn> : null}
                {acts.includes("resume") ? <Btn small icon="play" onClick={() => onDo(m, "resume")}>{t("mship.resume")}</Btn> : null}
                {acts.includes("change") && (panel?.plans.length ?? 0) > 0 ? <Btn small icon="repeat" onClick={() => onDo(m, "change")}>{t("mship.change")}</Btn> : null}
                {acts.includes("cancel") ? <Btn small onClick={() => onDo(m, "cancel")}>{t("mship.cancel")}</Btn> : null}
                {acts.includes("undo-cancel") ? <Btn small icon="undo-2" onClick={() => onDo(m, "undo-cancel")}>{t("mship.keep")}</Btn> : null}
                {acts.includes("record-cancel") ? <Btn small kind="quiet" icon="mail-open" onClick={() => onDo(m, "record-cancel")}>{t("letter.title")}</Btn> : null}
                {acts.includes("cancel-now") ? <Btn small kind="quiet" onClick={() => onDo(m, "cancel-now")}>{t("mship.endNow")}</Btn> : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </Panel>
  );
}

function Bookings({ d, people }: { d: Rec; people: string[] }) {
  const { t } = useI18n();
  const f = useFormat();
  const used = useUsed(d.plans);
  const [all, setAll] = useState(false);
  const shown = all ? d.bookings : d.bookings.slice(0, 10);
  return (
    <Panel title={t("rec.bookings")} right={<Chip>{t("rec.came", { n: d.bookings.filter((b) => b["state"] === "attended").length })}</Chip>}>
      {d.bookings.length === 0 ? <p className="sub">{t("rec.noBookings")}</p> : (
        <Table label={t("rec.bookings")} rows={shown} rowKey={(b) => String(b["id"])} columns={[
          { head: t("rec.when"), figure: true, cell: (b) => f.when(String(b["starts_at"])) },
          { head: t("s.class"), main: true, cell: (b) => <><Link view="session" rest={String(b["session_id"])} className="s-plain"><bdi>{str(b["title"])}</bdi></Link><span className="tiny" style={{ display: "block" }}>{nameIn(d.house.places, String(b["location_id"]))}{d.spots.get(String(b["spot_id"])) === undefined ? null : ` · ${d.spots.get(String(b["spot_id"]))!}`}</span></> },
          ...(people.length > 1 ? [{ head: t("rec.who"), cell: (b: Row) => <bdi>{firstName(d.names.get(String(b["person_id"])) ?? "")}</bdi> }] : []),
          { head: t("roster.uses"), cell: (b) => <bdi>{used(b)}</bdi> },
          { head: "", cell: (b) => <BookingChip booking={b} /> },
        ]} />
      )}
      {d.bookings.length > 10 && !all ? <Btn small kind="quiet" onClick={() => setAll(true)}>{t("rec.showAll", { n: d.bookings.length })}</Btn> : null}
    </Panel>
  );
}

function Packs({ d, port }: { d: Rec; port: StaffPort }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const today = todayOf(port);
  const id = String(d.person["id"]);
  return (
    <Panel title={t("packs.title")}>
      {d.packs.length === 0 ? <p className="sub">{t("packs.none")}</p> : (
        <Table label={t("packs.title")} rows={d.packs} rowKey={(p) => p.id} columns={[
          { head: t("way.pack"), main: true, cell: (p) => <b><bdi>{p.name}</bdi></b> },
          { head: t("packs.left"), cell: (p) => (p.left === null ? rich("packs.bought", { n: p.of }) : rich("way.left", { n: p.left, of: p.of })) },
          { head: t("packs.valid"), cell: (p) => (p.until === null ? <span className="tiny">{t(p.left === null ? "packs.askOffers" : "packs.fromFirst")}</span> : p.until < today ? <Chip>{rich("packs.over", { day: f.date(p.until) })}</Chip> : rich("way.until", { day: f.date(p.until) })) },
          { head: t("packs.for"), cell: (p) => { const [by, to] = [firstName(d.names.get(p.holder) ?? ""), firstName(d.names.get(p.forPerson ?? p.holder) ?? "")]; return p.forPerson === null || p.forPerson === p.holder ? <bdi>{to}</bdi> : <Link view="member" rest={p.forPerson === id ? p.holder : p.forPerson}>{t("packs.boughtFor", { by, name: to })}</Link>; } },
        ]} />
      )}
      {d.cameBack.map((p) => <Note key={p.id} tone="t-warn" icon="undo-2">{rich("packs.cameBack", { name: <bdi>{p.name}</bdi> })}</Note>)}
    </Panel>
  );
}

function Strikes({ d }: { d: Rec }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [n, days, off] = [setting(d.house, "strikes_count"), setting(d.house, "strikes_days"), setting(d.house, "strikes_block_days")];
  const counting = d.strikes.filter((x) => num(x["counts"]) === 1);
  const byId = new Map(d.bookings.map((b) => [String(b["id"]), b]));
  return (
    <Panel title={t("marks.title")} right={<Chip tone={counting.length >= n ? "t-danger" : counting.length > 0 ? "t-warn" : "t-n"}>{t("marks.n", { n: counting.length })}</Chip>}>
      {d.strikes.length === 0 ? <p className="sub">{t("marks.none")}</p> : (
        <ul>
          {d.strikes.map((x) => { const b = byId.get(String(x["booking_id"])); return <Item key={String(x["id"])} icon={x["kind"] === "no_show" ? "user-x" : "calendar-x"} tone="var(--warn)" title={<>{t(x["kind"] === "no_show" ? "booking.no_show" : "booking.late_cancelled")}{b === undefined ? null : <> · <bdi>{str(b["title"])}</bdi> <Mono>{f.when(String(b["starts_at"]))}</Mono></>}</>} sub={str(x["waived_at"]) !== null ? t("marks.lifted", { name: str(x["waived_by"]) ?? "" }) : num(x["stands"]) === 0 ? t("marks.gone") : rich("marks.at", { when: f.when(String(x["created_at"])) })} />; })}
        </ul>
      )}
      <p className="tiny">{t("marks.rule", { n, days, off })}</p>
    </Panel>
  );
}

const FEE: Record<string, Tone> = { waiting: "t-warn", unpaid: "t-warn", paid: "t-pos", waived: "t-n", refunded: "t-n" };
function Fees({ d, port, onWaive }: { d: Rec; port: StaffPort; onWaive: (fee: FeeView) => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  return (
    <Panel title={t("fees.title")}>
      {d.fees.length === 0 ? <p className="sub">{t("fees.none")}</p> : (
        <Table label={t("fees.title")} rows={d.fees} rowKey={(x) => String(x["id"])} columns={[
          { head: t("s.class"), main: true, cell: (x) => <><bdi>{str(x["title"])}</bdi> <Mono>{f.day(String(x["class_at"]))}</Mono>{x["state"] === "waiting" ? <span className="tiny" style={{ display: "block" }}>{rich("needs.waiveUntil", { when: f.when(String(x["waive_until"])) })}</span> : x["state"] === "unpaid" && str(x["asked_at"]) !== null ? <span className="tiny" style={{ display: "block" }}>{rich("fees.asked", { when: f.when(String(x["asked_at"])) })}</span> : null}</> },
          { head: t("fees.amount"), figure: true, cell: (x) => f.money(num(x["amount"]) ?? 0) },
          { head: t("fees.state"), cell: (x) => <Chip tone={FEE[String(x["state"])] ?? "t-n"}>{x["state"] === "waived" && str(x["waived_by"]) !== null ? t("fees.waivedBy", { name: firstName(str(x["waived_by"])!) }) : t(`fees.${String(x["state"])}` as MessageKey)}</Chip> },
          { head: "", cell: (x) => (x["state"] === "waiting" && port.me().can("fees", "update") ? <Btn small onClick={() => onWaive({ id: String(x["id"]), person: String(x["payer_id"]), name: d.name, title: str(x["title"]) ?? "", at: String(x["class_at"]), amount: num(x["amount"]) ?? 0, until: String(x["waive_until"]) })}>{t("waive.do")}</Btn> : null) },
        ]} />
      )}
      <p className="tiny">{t("fees.only")}</p>
    </Panel>
  );
}

function Family({ d, port, onAdd }: { d: Rec; port: StaffPort; onAdd: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const today = todayOf(port);
  const minor = underAge(str(d.person["born_on"]), today, setting(d.house, "age_of_majority"));
  return (
    <Panel title={t("kin.title")} right={!minor && port.me().can("guardian_links", "create") ? <Btn small icon="plus" onClick={onAdd}>{t("kin.add")}</Btn> : undefined}>
      {d.family.length === 0 && d.guardians.length === 0 ? <p className="sub">{t("kin.none")}</p> : null}
      <ul>
        {d.family.map(({ link, child }) => {
          const born = str(child["born_on"])?.slice(0, 10) ?? null;
          const login = str(child["email"]) !== null;
          return (
            <li key={String(link["id"])} className="s-line">
              <Avatar name={str(child["name"]) ?? ""} />
              <div className="grow">
                <Link view="member" rest={String(child["id"])}><bdi>{str(child["name"])}</bdi></Link>{born === null ? null : <span className="tiny"> · {rich("kin.years", { n: yearsOn(born, today) })}</span>}
                <div className="tiny">{t(login ? "kin.login" : "kin.noLogin", { name: firstName(d.name) })}</div>
                {str(link["desk_confirmed_at"]) === null ? null : <div className="tiny">{rich("kin.checked", { when: f.when(String(link["desk_confirmed_at"])) })}{str(link["desk_check"]) === null ? null : <> · <bdi>{str(link["desk_check"])}</bdi></>}</div>}
              </div>
              <Chip tone={link["state"] === "active" ? "t-pos" : "t-info"}>{t(link["state"] === "active" ? "kin.active" : "kin.invited")}</Chip>
            </li>
          );
        })}
        {d.guardians.map((g) => <Item key={String(g["id"])} icon="users-round" title={<Link view="member" rest={String(g["guardian_id"])}><bdi>{str(g["guardian_name"])}</bdi></Link>} sub={t("kin.isGuardian")} />)}
      </ul>
    </Panel>
  );
}

function Notes({ d, port }: { d: Rec; port: StaffPort }) {
  const { t } = useI18n();
  const f = useFormat();
  const p = usePress();
  const [body, setBody] = useState("");
  const me = port.me();
  const add = (e: FormEvent) => {
    e.preventDefault();
    void p.press(async () => { await port.create("notes", { person_id: d.person["id"], body: body.trim() }); }).then((ok) => { if (ok) setBody(""); });
  };
  return (
    <Panel title={t("notes.title")} right={<Chip icon="lock">{t("notes.staff")}</Chip>}>
      {d.notes.map((n) => (
        <div key={String(n["id"])} className="note staffnote">
          <Icon name="sticky-note" size={17} style={{ color: "var(--warn)" }} />
          <div className="grow"><bdi style={{ whiteSpace: "pre-wrap" }}>{str(n["body"])}</bdi><div className="tiny">{str(n["written_by"])} · <Mono>{f.when(String(n["created_at"]))}</Mono></div></div>
          {me.can("notes", "delete") ? <IconBtn small kind="quiet" icon="trash-2" label={t("notes.remove")} onClick={() => void p.press(() => port.remove("notes", String(n["id"])))} /> : null}
        </div>
      ))}
      {me.can("notes", "create") ? (
        <form className="col" style={{ gap: 8 }} onSubmit={add}>
          <TextArea label={t("notes.add")} hint={<><Icon name="shield-alert" size={13} style={{ display: "inline-block", verticalAlign: "-2px" }} /> <b>{t("notes.hint")}</b> {t("notes.who")}</>} value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} />
          <div className="row" style={{ justifyContent: "flex-end" }}><Btn small type="submit" busy={p.busy} disabled={body.trim() === ""}>{t("notes.save")}</Btn></div>
        </form>
      ) : null}
      <Problem error={p.error} />
    </Panel>
  );
}
