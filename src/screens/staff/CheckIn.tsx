/** Letting people in at the desk: a pass read by the camera, an exact address or code typed, or today's bookings by name. */
import { useState, type FormEvent } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { RulesList, RulesWords } from "../../components/HouseRules.tsx";
import { Btn, Chip, Icon, Mono, TextField, type IconName } from "../../components/ui.tsx";
import { num, str, type Row } from "../../data/rows.ts";
import { dayIn } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { Entry } from "../../staff/desk.ts";
import { classesOn, firstName, houseOf, isPast, nameIn, rowsFor, setting, TAKES, todayOf, type House, type Klass } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Ask, Cols, Link, None, Panel, Pending, Person, Problem, Stack, Table, Waits } from "../../staff/parts.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { usePress, useRead } from "../../staff/read.ts";
import { staff, useStaff } from "../../staff/state.ts";
import { useScanner } from "../../staff/useScanner.ts";

interface Seat { id: string; person: string; name: string; klass: Klass; spot: string | null; state: string; cameAt: string | null; by: string | null; who: string | null }

async function seatsOf(port: StaffPort, place: string): Promise<{ house: House; seats: Seat[] }> {
  const [house, all] = await Promise.all([houseOf(port), classesOn(port, todayOf(port))]);
  const classes = all.filter((c) => c.placeId === place && c.state !== "cancelled");
  const bookings = await rowsFor(port, "bookings", "session_id", classes.map((c) => c.id), [{ column: "state", op: "in", value: TAKES }]);
  const [people, spots] = await Promise.all([rowsFor(port, "people", "id", [...new Set(bookings.map((b) => String(b["person_id"])))]), port.rows("spots")]);
  const name = (rows: Row[], id: unknown) => str(rows.find((r) => String(r["id"]) === String(id))?.["name"]);
  return {
    house,
    seats: bookings.map((b) => ({ id: String(b["id"]), person: String(b["person_id"]), name: name(people, b["person_id"]) ?? "", klass: classes.find((c) => c.id === String(b["session_id"]))!, spot: name(spots, b["spot_id"]), state: String(b["state"]), cameAt: str(b["came_at"]), by: str(b["came_by"]), who: str(b["let_in_by"]) })),
  };
}

export default function CheckIn({ port }: ScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const { place, places } = useStaff((s) => s);
  const here = place ?? null;
  return (
    <Page title={t("staffnav.checkin")} sub={<><Mono>{f.day(todayOf(port))}</Mono> · <Mono>{f.time(new Date(port.now()).toISOString())}</Mono></>}>
      {here === null ? (
        <Panel title={t("door.where")}>
          <p className="sub">{t("door.whereSub")}</p>
          <div className="row wrap">{places.map((p) => <Btn key={p.id} icon="map-pin" onClick={() => staff.set({ place: p.id })}>{p.name}</Btn>)}</div>
        </Panel>
      ) : <Desk key={here} port={port} place={here} />}
    </Page>
  );
}

function Desk({ port, place }: { port: StaffPort; place: string }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const read = useRead(() => seatsOf(port, place), [port, place]);
  const [answer, setAnswer] = useState<{ entry: Entry; in: boolean } | null>(null);
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [sign, setSign] = useState<Extract<Entry, { ok: false }> | null>(null);
  const scan = usePress();
  const row = usePress();
  const passes = port.desk.open("pass");
  const look = (text: string) => scan.press(async () => {
    setAnswer(null);
    const entry = await port.desk.look(text, place);
    if (entry.ok) await port.desk.letIn(entry.booking);
    setAnswer({ entry, in: entry.ok });
  });
  const camera = useScanner(passes, (text) => void look(text), "environment");
  const d = read.status === "ready" ? read.value : null;
  const words = query.trim().toLowerCase();
  const found = words === "" || d === null ? [] : d.seats.filter((s) => s.name.toLowerCase().includes(words)).sort((a, b) => a.klass.startsAt.localeCompare(b.klass.startsAt) || a.name.localeCompare(b.name)).slice(0, 12);
  const came = d === null ? [] : d.seats.filter((s) => s.state === "attended" && s.cameAt !== null && dayIn(s.cameAt, port.zone()) === todayOf(port)).sort((a, b) => b.cameAt!.localeCompare(a.cameAt!));
  const opens = (c: Klass) => new Date(Date.parse(c.startsAt) - (d === null ? 60 : setting(d.house, "pass_minutes")) * 60_000).toISOString();
  return (
    <Cols wide="1.2fr 1fr">
      <Panel title={t("door.scan")} right={!passes ? undefined : camera.state === "on" ? <Chip tone="t-pos" icon="circle-dot">{t("door.cameraOn")}</Chip> : camera.state === "starting" ? <Chip>{t("door.cameraStarts")}</Chip> : <Chip tone="t-warn">{t("door.cameraOff")}</Chip>}>
        {!passes ? <Waits door="pass" /> : (
          <>
            <div className="s-scan">
              <video ref={camera.video} aria-hidden="true" muted playsInline />
              {camera.state === "on" || camera.state === "starting" ? <><span className="s-frame" aria-hidden="true" /><span className="s-hint">{t("door.hold")}</span></> : <span className="s-hint" style={{ position: "static" }}>{t(camera.state === "blocked" ? "door.blocked" : "door.noCamera")}</span>}
            </div>
            <form className="row" style={{ alignItems: "flex-end", gap: 8 }} onSubmit={(e: FormEvent) => { e.preventDefault(); if (typed.trim() !== "") void look(typed).then(() => setTyped("")); }}>
              <div className="grow"><TextField label={t("find.exact")} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} /></div>
              <Btn type="submit" busy={scan.busy}>{t("roster.checkIn")}</Btn>
            </form>
            <div aria-live="assertive">
              {answer !== null ? <Result entry={answer.entry} onSign={setSign} canSign={port.desk.open("sign") && port.me().can("rule_signatures", "create")} /> : null}
              <Problem error={scan.error} />
            </div>
            <p className="tiny">{t("door.rule", { n: d === null ? 60 : setting(d.house, "pass_minutes") })}</p>
          </>
        )}
      </Panel>
      <Stack>
        <Panel title={t("door.byName")}>
          <TextField label={t("s.name")} hint={t("door.byNameHint")} type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
          <Pending read={read} />
          <Problem error={row.error} />
          {words !== "" && d !== null && found.length === 0 ? <p className="sub" role="status">{t("door.nobody")}</p> : null}
          <ul>
            {found.map((s) => {
              const early = !isPast(port, opens(s.klass));
              const over = isPast(port, s.klass.endsAt) && s.klass.state !== "taught";
              return (
                <li key={s.id} className="s-line">
                  <span className="grow"><Person id={s.person} name={s.name} sub={<>{s.klass.title} <Mono>{f.time(s.klass.startsAt)}</Mono>{s.spot === null ? null : <> · <Mono>{s.spot}</Mono></>}</>} /></span>
                  {s.state === "attended" ? <Chip tone="t-pos">{s.cameAt === null ? t("booking.attended") : rich("roster.inAt", { time: f.time(s.cameAt) })}</Chip> : s.state === "held" ? <Chip tone="t-warn">{t("booking.held")}</Chip> : early ? <Chip>{rich("door.from", { time: f.time(opens(s.klass)) })}</Chip> : over ? <Chip>{t("class.ended")}</Chip> : <Btn small kind="primary" busy={row.busy} aria-label={t("roster.checkInWho", { name: s.name })} onClick={() => void row.press(() => port.desk.letIn(s.id))}>{t("roster.checkIn")}</Btn>}
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title={t("door.today")} right={<Chip>{t("door.soFar", { n: came.length })}</Chip>}>
          {came.length === 0 ? <p className="sub">{t("door.noneYet")}</p> : (
            <Table label={t("door.today")} rows={came.slice(0, 8)} rowKey={(s) => s.id} columns={[
              { head: t("s.time"), figure: true, cell: (s) => f.time(s.cameAt!) },
              { head: t("s.name"), main: true, cell: (s) => <bdi>{s.name}</bdi> },
              { head: t("s.class"), cell: (s) => <>{s.klass.title} <Mono>{f.time(s.klass.startsAt)}</Mono></> },
              { head: t("door.at"), cell: (s) => (s.by === "kiosk" ? t("door.tablet") : s.who === null ? <None /> : t(s.by === "instructor" ? "door.instructor" : "door.desk", { name: firstName(s.who) })) },
            ]} />
          )}
          {came.length > 8 ? <p className="tiny">{t("door.more", { n: came.length - 8 })}</p> : null}
        </Panel>
      </Stack>
      {sign !== null && d !== null ? <SignRules port={port} house={d.house} entry={sign} onClose={(entry) => { setSign(null); if (entry !== null) setAnswer({ entry, in: true }); }} place={place} /> : null}
    </Cols>
  );
}

const LOOK: Record<Extract<Entry, { ok: false }>["why"], { icon: IconName; tone: "danger" | "warn" | "pos" }> = {
  none: { icon: "calendar-x", tone: "danger" }, elsewhere: { icon: "map-pin", tone: "warn" }, early: { icon: "clock", tone: "warn" }, over: { icon: "clock", tone: "danger" }, rules: { icon: "scroll-text", tone: "warn" },
  in: { icon: "circle-check", tone: "pos" }, unknown: { icon: "circle-alert", tone: "danger" }, blocked: { icon: "ban", tone: "danger" }, owes: { icon: "credit-card", tone: "danger" },
};
/** What the door says of a pass: who and which class, or why not. Never the code. */
function Result({ entry: e, onSign, canSign }: { entry: Entry; onSign: (e: Extract<Entry, { ok: false }>) => void; canSign: boolean }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  if (e.ok)
    return (
      <div className="s-result" data-tone="pos">
        <Icon name="circle-check" size={28} />
        <div className="grow">
          <b><bdi>{e.person?.name ?? e.first}</bdi> · {e.title} <Mono>{f.time(e.startsAt)}</Mono>{e.spot === null ? null : <> · <Mono>{e.spot}</Mono></>} · {t("door.in")}</b>
          <span className="tiny" style={{ display: "block" }}>{[e.promoted ? t("roster.promoted") : null, e.used === null ? null : e.used.left === null ? e.used.name : `${e.used.name}: ${t("way.leftN", { n: e.used.left })}`, t("door.rulesSigned")].filter((x) => x !== null).join(" · ")}</span>
        </div>
        {e.person === null ? null : <Link view="member" rest={e.person.id}>{t("door.record")}</Link>}
      </div>
    );
  const look = LOOK[e.why];
  const class_ = e.title === undefined || e.startsAt === undefined ? null : <>{e.title} <Mono>{e.why === "none" ? f.when(e.startsAt) : f.time(e.startsAt)}</Mono>{e.spot == null ? null : <> · <Mono>{e.spot}</Mono></>}{e.why === "elsewhere" ? <> · {e.room}</> : e.why === "none" ? <> · {e.place}</> : null}</>;
  const head =
    e.why === "elsewhere" ? t("no.elsewhere", { place: e.place ?? "" }) : e.why === "early" ? rich("no.early", { time: f.time(e.at!) }) : e.why === "in" ? rich("no.in", { time: f.time(e.at!) }) : e.why === "blocked" ? rich("no.blocked", { day: f.day(e.at!) }) : e.why === "owes" ? rich("no.owes", { amount: f.money(num(e.amount) ?? 0) }) : t(`no.${e.why}`);
  return (
    <div className="s-result" data-tone={look.tone}>
      <Icon name={look.icon} size={26} />
      <div className="grow col" style={{ gap: 6 }}>
        <b>{head}</b>
        <span className="tiny">{e.why === "none" && class_ !== null ? <>{t("no.next")} {class_}</> : class_}{e.why === "rules" ? <> {t(canSign ? "no.rulesSub" : "waits.sign")}</> : e.why === "blocked" ? <> {t("no.blockedSub")}</> : e.why === "owes" ? <> {t("needs.owedSub")}</> : null}</span>
        <span className="row wrap" style={{ gap: 8 }}>
          {e.person === null ? null : <Link view="member" rest={e.person.id}>{t("no.open", { name: e.person.name })}</Link>}
          {e.why === "rules" && canSign ? <Btn small kind="primary" onClick={() => onSign(e)}>{t("no.sign")}</Btn> : null}
        </span>
      </div>
    </div>
  );
}

function SignRules({ port, house, entry, place, onClose }: { port: StaffPort; house: House; entry: Extract<Entry, { ok: false }>; place: string; onClose: (entry: Entry | null) => void }) {
  const { t } = useI18n();
  const p = usePress();
  const [name, setName] = useState("");
  const read = useRead(async () => (await port.rows("house_rules", { where: [{ column: "state", op: "eq", value: "current" }] }))[0] ?? null, [port]);
  const rules = read.status === "ready" ? read.value : null;
  const go = () => p.press(async () => {
    await port.desk.signRules(entry.booking!, name.trim());
    await port.desk.letIn(entry.booking!);
  });
  return (
    <Ask title={t("signed.title")} yes={t("no.signIn")} no={t("s.cancel")} busy={p.busy} error={p.error} disabled={name.trim().split(/\s+/).length < 2} onNo={() => onClose(null)} onYes={() => void go().then((ok) => { if (ok) onClose({ ok: true, booking: entry.booking!, person: entry.person, first: firstName(entry.person?.name ?? ""), title: entry.title ?? "", startsAt: entry.startsAt ?? "", spot: entry.spot ?? null, room: entry.room ?? nameIn(house.places, place), instructor: null, promoted: false, used: null, signed: true }); })}>
      <p className="sub">{t("no.typesName", { name: entry.person?.name ?? "" })}</p>
      <Pending read={read} />
      {rules !== null ? <><RulesList body={str(rules["body"]) ?? ""} /><RulesWords version={num(rules["version"]) ?? 1} /></> : null}
      <TextField label={t("rules.sign")} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
    </Ask>
  );
}
