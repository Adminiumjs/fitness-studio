/**
 * The book sheet: Adminium's answer for one class and one person, drawn. What they hold comes best first and the button
 * says what it uses; where nothing covers the class, it can be bought here; where they can't book, the sheet says why and
 * until when. A press that Adminium refuses in the end (somebody took the place meanwhile) shows the new answer.
 */
import { useState, type ReactNode } from "react";

import { BornQuestion } from "../../components/BornQuestion.tsx";
import { RulesCard, useSignature } from "../../components/HouseRules.tsx";
import { SessionHead, SetDateLine, SoldBy } from "../../components/parts.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { SpotGrid, spotHeading } from "../../components/SpotGrid.tsx";
import { Loading, Offline, State } from "../../components/States.tsx";
import { Btn, Chip, Mono, Note, Radio } from "../../components/ui.tsx";
import { firstOf, Refused, type BookAnswer, type BookInput, type Booking, type Holding, type House, type MemberPort, type Refusal, type Session, type Studio, type Waiting } from "../../data/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { ordinal } from "../../i18n/ordinal.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { app, go, refreshMine, signInThen, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";

const close = () => app.set({ sheet: null });
const newKey = () => globalThis.crypto.randomUUID();

/** "Ten Classes · 7 left, until 14 Oct 2027 · uses 1" */
export function HoldingLine({ holding: h }: { holding: Holding }) {
  const { rich } = useI18n();
  const f = useFormat();
  const name = <b key="n">{h.name}</b>;
  if (h.way === "pack") return h.until === null ? rich("book.pack", { name, left: h.left ?? 0 }) : rich("book.packUntil", { name, left: h.left ?? 0, day: f.date(h.until) });
  if (h.used === null) return rich("book.included", { name });
  if (h.used.of === null) return rich(h.used.per === "week" ? "book.includedWeek" : "book.included", { name, n: h.used.count });
  return rich(h.used.per === "week" ? "book.includedOfWeek" : "book.includedOfMonth", { name, n: h.used.count, of: h.used.of });
}

/** Until when a cancel is free, and what it costs after. */
export function CancelLine({ answer, late, hours }: { answer: { until: string | null; free: boolean }; late: Holding["late"]; hours: number }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  if (answer.until === null) return null;
  const cost = late.kind === "credit" ? t(answer.free ? "cancel.thenCredit" : "cancel.nowCredit") : late.kind === "fee" ? rich("cancel.thenFee", { amount: f.money(late.amount) }) : late.kind === "price" ? t(answer.free ? "cancel.thenPrice" : "cancel.nowPrice") : null;
  return (
    <Note icon="clock">
      {answer.free ? rich("cancel.freeUntil", { when: f.when(answer.until) }) : rich("cancel.freeEnded", { when: f.when(answer.until), hours: String(hours) })} {cost}
    </Note>
  );
}

export function RefusalState({ refusal, session, name }: { refusal: Refusal; session: Session; name: string | null }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const strikes = useApp((s) => s.studio?.strikes);
  switch (refusal.why) {
    case "full":
      return <State tone="t-warn" icon="users-round" title={t("slot.full")}>{session.listOn ? rich("refuse.fullList", { n: session.waiting }) : t("refuse.full")}</State>;
    case "not-open":
      return (
        <State tone="t-info" icon="calendar-clock" title={t("refuse.notOpen")}>
          {refusal.membersOpenAt !== null ? rich("refuse.notOpenBoth", { when: f.when(refusal.opensAt), members: f.when(refusal.membersOpenAt) }) : rich("tt.opensAll", { when: f.when(refusal.opensAt) })}
        </State>
      );
    case "blocked":
      return <State tone="t-danger" icon="ban" title={rich("state.blocked", { day: f.day(refusal.until) })}>{t("state.blockedSub", { n: strikes?.count ?? 0, days: strikes?.days ?? 0 })}</State>;
    case "scheduled":
      return <State tone="t-info" icon="calendar-check" title={rich("state.starts", { day: f.day(refusal.startsOn) })}>{rich("state.startsSub", { plan: <b key="p">{refusal.plan}</b>, day: f.day(refusal.startsOn) })}</State>;
    case "paused":
      return <State tone="t-n" icon="circle-pause" title={rich("state.paused", { day: f.day(refusal.until) })}>{t("state.pausedSub", { plan: refusal.plan })}</State>;
    case "age": {
      const range = refusal.from !== null && refusal.to !== null ? `${String(refusal.from)}–${String(refusal.to)}` : `${String(refusal.from ?? refusal.to ?? "")}`;
      return (
        <Note tone="t-warn" icon="circle-alert" alert>
          <b>{rich("refuse.age", { title: <span key="t">{session.title}</span>, range })}</b> {name !== null && refusal.age !== null ? rich("refuse.ageIs", { name: <span key="n">{name}</span>, age: String(refusal.age) }) : null} {t("refuse.ageDo")}
        </Note>
      );
    }
    case "same-time":
      return (
        <Note tone="t-warn" icon="circle-alert" alert>
          <b>{t("refuse.sameTime")}</b> {refusal.title}, <Mono>{f.slot(refusal.startsAt, refusal.endsAt)}</Mono>
          {refusal.room !== "" ? `, ${refusal.room}` : ""}.
        </Note>
      );
    case "owes":
      return <State tone="t-danger" icon="circle-alert" title={refusal.amount === null ? t("state.owesSome") : rich("state.owes", { amount: f.money(refusal.amount) })} />;
    case "born":
      return null;
    case "already":
      return <State tone="t-pos" icon="circle-check" title={t("refuse.already")} />;
    case "limit":
      return <State tone="t-info" icon="calendar-check" title={t(refusal.per === "week" ? "refuse.limitWeek" : "refuse.limitMonth", { of: refusal.of })}>{rich("refuse.limitAgain", { day: f.day(refusal.again) })}</State>;
    case "over":
      return <State tone="t-n" icon="clock" title={t("refuse.over")}>{t("refuse.overSub")}</State>;
    case "gone":
      return <State tone="t-n" icon="undo-2" title={t("refuse.gone")}>{t("refuse.goneSub")}</State>;
    case "paying":
      return <State tone="t-info" icon="hourglass" title={t("refuse.paying")}>{t("refuse.payingSub")}</State>;
    case "ask":
      return <State tone="t-n" icon="info" title={t("refuse.ask")}>{t("refuse.askSub")}</State>;
  }
}

interface Props {
  port: MemberPort;
  studio: Studio;
  house: House;
  sessionId: string;
  onPrices: () => void;
}
type Bought = BookInput["with"];

export function BookSheet({ port, studio, house, sessionId, onPrices }: Props) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const { me, forId, view, rest } = useApp((s) => s);
  const child = me?.children.find((c) => c.id === forId) ?? null;
  const today = f.dayOf(new Date(port.now()).toISOString());
  // The class is on the page already; a sheet opened by an address asks for the weeks ahead.
  const found = useAsync(async () => (await port.sessions(today, f.dayOf(new Date(port.now() + 60 * 86_400_000).toISOString()))).find((s) => s.id === sessionId) ?? null, [port, sessionId]);
  const asked = useAsync(async () => (me === null ? null : port.mayBook(sessionId, forId)), [port, sessionId, forId, me?.id]);
  const [holding, setHolding] = useState<string | null>(null);
  const [picked, setSpot] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<ReactNode>(null);
  const [key, setKey] = useState(newKey);
  const [done, setDone] = useState<{ booked: Booking } | { waiting: Waiting } | null>(null);
  const [signedAt, setSignedAt] = useState<string | null>(null);
  const [past, setPast] = useState(false);
  const signature = useSignature("");

  const session = found.status === "ready" ? found.value : null;
  const wrap = (title: ReactNode, body: ReactNode, foot?: ReactNode) => (
    <Sheet title={title} onClose={close} foot={foot}>
      {body}
    </Sheet>
  );
  if (found.status === "error" || asked.status === "error") return wrap(t("slot.book"), <Offline error={found.status === "error" ? found.error : asked.status === "error" ? asked.error : null} onRetry={() => { found.reload(); asked.reload(); }} />);
  if (asked.status === "waiting") return wrap(t("slot.book"), <Note>{rich("state.waiting", { contact: studio.email ?? studio.name })}</Note>);
  if (found.status !== "ready" || asked.status !== "ready") return wrap(t("slot.book"), <Loading />);
  if (session === null) return wrap(t("slot.book"), <State tone="t-n" icon="clock" title={t("refuse.over")}>{t("refuse.overSub")}</State>);

  const head = <SessionHead session={session} house={house} />;
  const title = t(session.free <= 0 && me !== null && asked.value?.may === "wait" ? "book.titleFull" : "book.title", { title: session.title });
  const answer = asked.value;
  if (answer === null || me === null) {
    return wrap(
      title,
      <>
        {head}
        <p className="sub">{t("book.signInSub")}</p>
      </>,
      <Btn kind="primary" wide onClick={() => { signInThen(view, rest); app.set({ after: { view, rest, sheet: sessionId } }); }}>
        {t("book.signIn")}
      </Btn>,
    );
  }

  // The first free spot is theirs until they pick another; one that was taken meanwhile is let go.
  const free = answer.spots?.filter((x) => x.state === "free") ?? [];
  const spot = free.find((x) => x.id === picked)?.id ?? free[0]?.id ?? null;
  const send = async (what: string, work: () => Promise<void>) => {
    setBusy(what);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setKey(newKey());
      if (error instanceof Refused) setProblem(error.refusal.why === "full" ? t("book.justFull") : t("book.changed"));
      else setProblem(t("common.notSaved"));
      asked.reload();
      found.reload();
    } finally {
      setBusy(null);
    }
  };
  const book = (withWhat: BookInput["with"], needsSpot: boolean) => {
    if (needsSpot && spot === null) {
      setProblem(t("spot.needed"));
      return;
    }
    void send("holding" in withWhat ? "holding" : "single", async () => {
      const made = await port.book({ sessionId, forId, with: withWhat, spotId: spot, price: "dropIn" in withWhat ? (answer.buy.dropIn?.price ?? null) : null, key });
      if (made.kind === "pay") {
        window.location.assign(made.url);
        return;
      }
      setDone({ booked: made.booking });
      await refreshMine();
    });
  };
  const alert = problem !== null ? <Note tone="t-warn" icon="circle-alert" alert>{problem}</Note> : null;

  // ── after the press ──
  if (done !== null && "booked" in done)
    return wrap(
      t("book.done"),
      <>
        {head}
        <Note tone="t-pos" icon="circle-check" live>
          <b>{child === null ? t("book.booked") : t("book.bookedFor", { name: firstOf(child.name) })}</b> {done.booked.spot !== null ? rich("book.spot", { spot: done.booked.spot }) : null} {done.booked.used === null ? null : done.booked.way === "membership" ? t("book.includedIn", { name: done.booked.used }) : t("book.used", { name: done.booked.used })}
        </Note>
        <p className="tiny">{rich("book.passFrom", { when: f.when(new Date(Date.parse(session.startsAt) - 3_600_000).toISOString()) })}</p>
      </>,
      <>
        <Btn kind="primary" wide onClick={() => go("classes")}>{t("book.toMine")}</Btn>
        <Btn kind="quiet" wide onClick={close}>{t("common.close")}</Btn>
      </>,
    );
  if (done !== null)
    return wrap(
      t("book.onList"),
      <>
        {head}
        <Note tone="t-acc" icon="hourglass" live>{rich("book.onListPlace", { place: ordinal(locale, done.waiting.position) })}</Note>
        <ListWords answer={answer} />
      </>,
      <>
        <Btn kind="primary" wide onClick={() => go("classes")}>{t("book.toMine")}</Btn>
        <Btn kind="quiet" wide onClick={close}>{t("common.close")}</Btn>
      </>,
    );

  // ── the house rules come first, for whoever may go on ──
  if (answer.may !== "no" && (answer.rules !== null || signedAt !== null) && !past) {
    const rules = answer.rules;
    if (signedAt === null && !port.has("sign")) return wrap(t("rules.before"), <>{head}<Note>{rich("state.waiting", { contact: studio.email ?? studio.name })}</Note></>);
    if (rules !== null || signedAt !== null)
      return wrap(
        t("rules.before"),
        <>
          {child !== null ? <p className="sub">{t("rules.forChild", { name: firstOf(child.name) })}</p> : null}
          {rules !== null ? <RulesCard rules={rules} name={signature.name} onName={signature.setName} signed={signedAt} signer={signature.name.trim()} problem={signature.problem} /> : null}
          {alert}
        </>,
        signedAt !== null ? (
          <Btn kind="primary" wide onClick={() => { setPast(true); asked.reload(); }}>{t("rules.continue")}</Btn>
        ) : (
          <Btn kind="primary" wide busy={busy !== null} onClick={() => { if (signature.check()) void send("sign", async () => setSignedAt(await port.sign(rules!.version, signature.name.trim(), forId))); }}>
            {t("rules.signDo")}
          </Btn>
        ),
      );
  }

  const spots = answer.spots === null ? null : (
    <div className="col" style={{ gap: 8 }}>
      <span className="eyebrow">{t(spotHeading(house.rooms.find((r) => r.id === session.roomId)?.spotKind ?? null))}</span>
      <SpotGrid spots={answer.spots} chosen={spot} onPick={(id) => { setSpot(id); setProblem(null); }} room={house.rooms.find((r) => r.id === session.roomId)?.name ?? ""} />
      <p className="tiny">{t("spot.noNames")}</p>
    </div>
  );
  const mine = answer.holdings.find((h) => h.key === holding) ?? answer.holdings[0];

  if (answer.may === "wait")
    return wrap(
      title,
      <>
        {head}
        {answer.holdings.length > 0 ? (
          <div className="col" style={{ gap: 8 }}>
            <span className="eyebrow">{t("book.hold")}</span>
            <p><HoldingLine holding={answer.holdings[0]!} /></p>
          </div>
        ) : null}
        <Chip tone="t-warn" icon="users-round">{rich("book.fullOf", { places: session.places })}</Chip>
        {answer.list !== null ? <p>{rich("book.joinPlace", { place: <b key="p">{ordinal(locale, answer.list.position)}</b> })}</p> : null}
        <ListWords answer={answer} />
        {answer.askBorn ? <BornQuestion port={port} forId={forId} name={null} why="buy" onKept={asked.reload} /> : null}
        {alert}
      </>,
      answer.askBorn ? undefined : <Btn kind="primary" wide icon="users-round" busy={busy !== null} onClick={() => void send("wait", async () => { setDone({ waiting: await port.joinList(sessionId, forId, key) }); await refreshMine(); })}>
        {t("book.join")}
      </Btn>,
    );

  if (answer.may === "no")
    return wrap(
      title,
      <>
        {head}
        {answer.refusal !== null ? <RefusalState refusal={answer.refusal} session={session} name={child === null ? null : firstOf(child.name)} /> : null}
        {answer.refusal?.why === "born" ? <BornQuestion port={port} forId={forId} name={child === null ? null : firstOf(child.name)} why="class" onKept={asked.reload} /> : null}
        {answer.refusal?.why === "not-open" && !me.member && answer.refusal.membersOpenAt !== null ? <p className="tiny">{rich("refuse.earlier", { when: f.when(answer.refusal.opensAt) })}</p> : null}
        {answer.refusal?.why === "ask" && me.paidBy !== null ? <p className="sub">{t("book.askGuardian", { name: me.paidBy })}</p> : null}
        {alert}
      </>,
      answer.refusal?.why === "born" ? undefined : answer.refusal?.why === "same-time" || answer.refusal?.why === "already" ? (
        <Btn wide onClick={() => go("classes")}>{t("book.toMine")}</Btn>
      ) : answer.refusal?.why === "owes" ? (
        <Btn kind="primary" wide onClick={() => go("membership")}>{t("state.owesDo")}</Btn>
      ) : (
        <Btn wide onClick={close}>{t("book.back")}</Btn>
      ),
    );

  // A class with a place left and no spot to stand on: the rest are out of order, so nothing here can be booked.
  if (answer.spots !== null && spot === null && answer.refusal === null)
    return wrap(title, <>{head}<State tone="t-n" icon="users-round" title={t("spot.none")}>{t("spot.noneSub")}</State>{spots}</>, <Btn wide onClick={close}>{t("book.back")}</Btn>);

  if (mine === undefined && answer.askBorn)
    return wrap(title, <>{head}{answer.refusal !== null ? <RefusalState refusal={answer.refusal} session={session} name={null} /> : <span className="eyebrow">{t("book.nothing")}</span>}<BornQuestion port={port} forId={forId} name={null} why="buy" onKept={asked.reload} /></>);

  if (mine === undefined) {
    const buy = (what: Bought, label: string, primary: boolean, id: string) => (
      <Btn small kind={primary ? "primary" : "plain"} busy={busy === id} disabled={busy !== null} onClick={() => book(what, answer.spots !== null)}>{label}</Btn>
    );
    const { intro, dropIn } = answer.buy;
    const oneOnly = intro === null && dropIn !== null;
    return wrap(
      title,
      <>
        {head}
        {answer.refusal !== null ? <RefusalState refusal={answer.refusal} session={session} name={null} /> : null}
        {spots}
        <div className="col" style={{ gap: 10 }}>
          {answer.refusal === null ? <span className="eyebrow">{t("book.nothing")}</span> : null}
          {intro !== null ? (
            <div className="card pad-s col" style={{ gap: 6, borderColor: "var(--accent)" }}>
              <div className="row"><b className="grow">{t("book.intro", { name: intro.name })}</b><b className="m">{f.money(intro.price)}</b></div>
              <p className="tiny">{rich("book.introSub", { n: intro.classes })}</p>
              <Btn small kind="primary" onClick={() => go("join", `k-${intro.id}`)}>{t("book.introDo")}</Btn>
            </div>
          ) : null}
          {dropIn !== null ? (
            <div className="card pad-s col" style={{ gap: 6 }}>
              <div className="row"><b className="grow">{t("book.single")}</b><b className="m">{f.money(dropIn.price)}</b></div>
              <p className="tiny">{t("book.singleSub")}</p>
              <SetDateLine studio={studio} />
              {oneOnly ? null : buy({ dropIn: dropIn.id }, t("book.singleDo"), false, "single")}
            </div>
          ) : null}
          <Btn kind="quiet" small style={{ alignSelf: "flex-start" }} onClick={onPrices}>{t("price.seeAll")}</Btn>
          <SoldBy studio={studio} />
        </div>
        <CancelLine answer={answer.cancel} late={{ kind: "price" }} hours={studio.cancelHours} />
        {alert}
      </>,
      oneOnly ? <Btn kind="primary" wide busy={busy !== null} onClick={() => book({ dropIn: dropIn.id }, answer.spots !== null)}>{t("book.singleDo")}</Btn> : undefined,
    );
  }

  const what = { left: mine.left ?? 0, pack: mine.name, plan: mine.name, ...(child === null ? {} : { name: firstOf(child.name) }) };
  const label = mine.way === "pack" ? t(child === null ? "book.doPack" : "book.doPackFor", what) : t(child === null ? "book.doIncluded" : "book.doIncludedFor", what);
  return wrap(
    title,
    <>
      {head}
      <div className="col" style={{ gap: 8 }} role="radiogroup" aria-label={t("book.hold")}>
        <span className="eyebrow">{t(answer.holdings.length > 1 ? "book.holdBest" : "book.hold")}</span>
        {answer.holdings.map((h) => (
          <Radio key={h.key} name="holding" checked={h.key === mine.key} onChange={() => setHolding(h.key)} label={<HoldingLine holding={h} />} />
        ))}
      </div>
      {spots}
      <CancelLine answer={answer.cancel} late={mine.late} hours={studio.cancelHours} />
      {alert}
    </>,
    <Btn kind="primary" wide icon="circle-check" busy={busy !== null} onClick={() => book({ holding: mine.key }, answer.spots !== null)}>
      {label}
    </Btn>,
  );
}

/** What the list does for this person: books them with what they hold, or keeps a place for them to take. */
function ListWords({ answer }: { answer: BookAnswer }) {
  const { rich } = useI18n();
  const f = useFormat();
  if (answer.list === null) return null;
  const h = answer.holdings[0];
  return (
    <>
      <p>
        {h === undefined
          ? rich("list.offer", { when: f.when(answer.list.cutoffAt) })
          : h.way === "pack"
            ? rich("list.usesPack", { when: f.when(answer.list.cutoffAt), name: <span key="n">{h.name}</span> })
            : rich("list.usesPlan", { when: f.when(answer.list.cutoffAt), name: <span key="n">{h.name}</span> })}
      </p>
      {answer.list.freeUntil !== null ? <p className="tiny">{rich("list.free", { time: f.time(answer.list.freeUntil) })}</p> : null}
    </>
  );
}
