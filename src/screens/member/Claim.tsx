/**
 * A place offered from the waiting list: what it is, until when it is theirs, what it uses or costs, and two buttons. The
 * time is Adminium's: a press after it is answered "too late", and one after somebody took the place "already taken".
 */
import { useEffect, useState, type ReactNode } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { SessionHead, SetDateLine, SoldBy } from "../../components/parts.tsx";
import { Loading, Offline, State } from "../../components/States.tsx";
import { Btn, Icon, Mono, Note } from "../../components/ui.tsx";
import type { OfferDone } from "../../data/port.ts";
import { addDays } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { go, refreshMine, say, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { CancelLine, HoldingLine } from "./BookSheet.tsx";
import { NotFound } from "./NotFound.tsx";
import { SignInFirst } from "./SignInFirst.tsx";

const HOUR = 3_600_000;

export default function Claim({ port, studio, house, rest }: MemberScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const me = useApp((s) => s.me);
  const today = f.dayOf(new Date(port.now()).toISOString());
  const read = useAsync(async () => (me === null || rest === null ? null : Promise.all([port.offer(rest), port.sessions(today, addDays(today, 60)).then((all) => all.find((s) => s.id === rest) ?? null), port.bookings().then((all) => all.some((b) => b.sessionId === rest && b.forId === null && b.state === "booked"))])), [port, me?.id, rest]);
  const [end, setEnd] = useState<Exclude<OfferDone, { kind: "pay" }> | null>(null);
  const [busy, setBusy] = useState<"take" | "pass" | null>(null);
  const [problem, setProblem] = useState(false);
  const [, setTick] = useState(0);
  const until = read.status === "ready" ? (read.value?.[0]?.until ?? null) : null;
  // The page left open past the end says so by itself.
  useEffect(() => {
    const ms = until === null ? 0 : Date.parse(until) - port.now();
    if (ms <= 0 || ms > 24 * HOUR) return;
    const id = setTimeout(() => setTick((n) => n + 1), ms + 500);
    return () => clearTimeout(id);
  }, [until, port]);

  const page = (inner: ReactNode) => (
    <div className="card-narrow col" style={{ gap: 16 }}>
      <h1 className="h1">{t("claim.title")}</h1>
      {inner}
    </div>
  );
  if (me === null) return <SignInFirst title={t("claim.title")} view="claim" rest={rest} />;
  if (read.status === "waiting") return page(<Note>{rich("state.waiting", { contact: studio.email ?? studio.name })}</Note>);
  if (read.status === "error") return page(<Offline error={read.error} onRetry={read.reload} />);
  if (read.status !== "ready") return <Loading />;
  const [offer, session, isIn] = read.value ?? [null, null, false];
  const mine = <Btn onClick={() => go("classes")}>{t("book.toMine")}</Btn>;
  // The mail's link, opened again after the place was taken.
  if (offer === null && session !== null && isIn) return page(<><Note tone="t-pos" icon="circle-check"><b>{t("book.booked")}</b> {session.title}, <Mono>{f.when(session.startsAt)}</Mono>.</Note>{mine}</>);
  if (offer === null || session === null) return <NotFound />;

  const night = studio.quiet === null ? null : (
    <p className="tiny row" style={{ gap: 6, alignItems: "flex-start" }}>
      <Icon name="moon" size={14} style={{ marginTop: 2 }} />
      <span>{rich("claim.night", { from: studio.quiet.from, to: studio.quiet.to })}</span>
    </p>
  );
  const state = end?.kind ?? (offer.state !== "open" ? offer.state : until !== null && Date.parse(until) <= port.now() ? "late" : "open");
  if (end?.kind === "booked")
    return page(
      <>
        <Note tone="t-pos" icon="circle-check" live>
          <b>{t("book.booked")}</b> {session.title}, <Mono>{f.when(session.startsAt)}</Mono>{end.booking.spot !== null ? <>, {rich("mine.spot", { spot: end.booking.spot })}</> : null}.{end.paid !== null ? <> {rich("claim.paid", { name: <span key="n">{offer.dropIn?.name ?? t("mine.single")}</span>, amount: f.money(end.paid) })}</> : null}
        </Note>
        <p className="tiny">{rich("book.passFrom", { when: f.when(new Date(Date.parse(session.startsAt) - HOUR).toISOString()) })}{end.paid !== null ? ` ${t("claim.receipt", { studio: studio.name })}` : ""}</p>
        {mine}
      </>,
    );
  if (state === "late") return page(<><State tone="t-n" icon="clock" title={t("claim.late")}>{t("claim.stillWaiting")}</State>{mine}</>);
  if (state === "taken") return page(<><Note tone="t-warn" icon="circle-alert" alert><b>{t("claim.taken")}</b> {t("claim.takenSub")}</Note>{mine}</>);

  const { holding, dropIn } = offer;
  const price = holding === null ? (dropIn?.price ?? null) : null;
  const take = async () => {
    setBusy("take");
    setProblem(false);
    try {
      const done = await port.takeOffer(offer.sessionId);
      if (done.kind === "pay") {
        window.location.assign(done.url);
        return;
      }
      await refreshMine();
      setEnd(done);
    } catch {
      setProblem(true);
    } finally {
      setBusy(null);
    }
  };
  const pass = async () => {
    setBusy("pass");
    setProblem(false);
    try {
      await port.passOffer(offer.sessionId);
      await refreshMine();
      say(t("claim.passed"));
      go("classes");
    } catch {
      setProblem(true);
      setBusy(null);
    }
  };
  return page(
    <>
      <div className="col" style={{ gap: 6 }}>
        <span className="eyebrow">{t("claim.freed")}</span>
        <SessionHead session={session} house={house} />
      </div>
      <div className="card pad col" style={{ gap: 8, border: "2px solid var(--accent-2)", textAlign: "center", alignItems: "center" }}>
        <Icon name="ticket" size={28} />
        {offer.until !== null ? <b style={{ fontSize: 22, fontFamily: "var(--font-display)" }}>{rich("claim.until", { time: f.dayOf(offer.until) === f.dayOf(new Date(port.now()).toISOString()) ? f.time(offer.until) : f.when(offer.until) })}</b> : null}
        <p className="tiny">{offer.offeredAt !== null ? rich("claim.offered", { when: f.when(offer.offeredAt) }) : null}{offer.spot !== null ? <> · {rich("mine.spot", { spot: offer.spot })}</> : null}</p>
      </div>
      <div className="col" style={{ gap: 8 }}>
        <span className="eyebrow">{t(holding === null ? "claim.pay" : "book.hold")}</span>
        <div className="card pad-s row">
          {holding !== null ? <span className="grow"><HoldingLine holding={holding} /></span> : dropIn !== null ? (
            <>
              <span className="grow"><b>{dropIn.name}</b><span className="tiny" style={{ display: "block" }}>{t("claim.paySub")}</span></span>
              <b className="m">{f.money(dropIn.price)}</b>
            </>
          ) : <span className="grow">{t("book.nothing")}</span>}
        </div>
        {price !== null ? <SetDateLine studio={studio} /> : null}
        {price !== null ? <SoldBy studio={studio} /> : null}
      </div>
      <CancelLine answer={offer.cancel} late={holding?.late ?? { kind: "price" }} hours={studio.cancelHours} />
      {problem ? <Note tone="t-warn" icon="circle-alert" alert>{t("common.notSaved")}</Note> : null}
      <div className="col" style={{ gap: 8 }}>
        {holding !== null || dropIn !== null ? <Btn kind="second" wide icon="ticket" busy={busy === "take"} disabled={busy !== null} onClick={() => void take()}>{price === null ? t("mine.take") : t("claim.takePay", { amount: f.money(price) })}</Btn> : null}
        <Btn kind="quiet" wide busy={busy === "pass"} disabled={busy !== null} onClick={() => void pass()}>{t("claim.pass")}</Btn>
      </div>
      {night}
    </>,
  );
}
