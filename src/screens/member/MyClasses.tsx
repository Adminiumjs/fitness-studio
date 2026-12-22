/** One's own classes: a place offered, what is booked, where one waits, what was, and the private calendar address. */
import { useState } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { hrefOf } from "../../app/address.ts";
import { classIcon } from "../../components/icons.ts";
import { Loading, Nothing } from "../../components/States.tsx";
import { useWith } from "../../components/SessionCard.tsx";
import { Btn, Chip, Go, Icon, Mono, Note } from "../../components/ui.tsx";
import { firstOf, type Booking, type Session, type Waiting } from "../../data/port.ts";
import { addDays } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { ordinal } from "../../i18n/ordinal.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { go, refreshMine, say, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { CancelSheet } from "./CancelSheet.tsx";
import { FeedSheet } from "./FeedSheet.tsx";
import { SignInFirst } from "./SignInFirst.tsx";
import { Standing } from "./Standing.tsx";

/** How many past classes stand open; the rest behind a press. */
const PAST = 6;

export default function MyClasses({ port, house }: MemberScreenProps) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const by = useWith(house);
  const { me, mine, forId } = useApp((s) => s);
  const [cancelling, setCancelling] = useState<Booking | null>(null);
  const [feed, setFeed] = useState(false);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const today = f.dayOf(new Date(port.now()).toISOString());
  const wallet = useAsync(async () => (me === null ? null : port.wallet()), [port, me]);
  // The classes behind the rows: a waiting list row knows its class by id alone.
  const near = useAsync(async () => (me === null ? [] : port.sessions(addDays(today, -1), addDays(today, 60))), [port, me?.id, today]);
  if (me === null) return <SignInFirst title={t("nav.classes")} view="classes" />;

  const theirs = (x: { forId: string | null }) => forId === null || x.forId === forId;
  const childName = (id: string | null) => { const c = me.children.find((x) => x.id === id); return c === undefined ? null : firstOf(c.name); };
  const sessions = new Map((near.status === "ready" ? near.value : []).map((s) => [s.id, s]));
  const over = (b: Booking) => Date.parse(b.endsAt) <= port.now() || !["held", "booked"].includes(b.state);
  const bookings = mine.bookings.filter(theirs);
  const upcoming = bookings.filter((b) => !over(b));
  const past = bookings.filter((b) => over(b) && b.state !== "lapsed").sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  const offered = mine.waiting.filter((w) => theirs(w) && w.state === "offered");
  const waiting = mine.waiting.filter((w) => theirs(w) && w.state === "waiting");
  const packs = wallet.status === "ready" ? (wallet.value?.packs ?? []).filter((p) => (p.left ?? p.classes) > 0 && (p.state === "ready" || p.state === "waiting") && p.forName === (forId === null ? null : childName(forId))) : [];
  const roomOf = (id: string | null) => house.rooms.find((r) => r.id === id)?.name;
  const placeOf = (id: string) => house.locations.find((l) => l.id === id)?.name;
  const when = (at: string) => <Mono>{`${f.day(at)} ${f.time(at)}`}</Mono>;
  const soon = (at: string) => (f.dayOf(at) === today ? f.time(at) : f.when(at));
  const uses = (b: Booking) => (b.way === "membership" ? (b.used === null ? t("mine.byMembership") : t("mine.included", { name: b.used })) : b.way === "pack" ? (b.used === null ? t("mine.byPack") : t("mine.oneOf", { name: b.used })) : b.way === "free" ? t("mine.free") : t("mine.single"));
  const typeOf = (b: { sessionId: string; title: string }) => house.types.find((x) => x.id === sessions.get(b.sessionId)?.typeId || x.name === b.title);
  const title = (name: string, typeId: string | undefined) => (typeId === undefined ? <b>{name}</b> : <Go href={hrefOf("type", typeId)} onGo={() => go("type", typeId)} style={{ color: "inherit", fontWeight: 700 }}>{name}</Go>);

  const upRow = (b: Booking) => {
    const type = typeOf(b);
    const child = childName(b.forId);
    const free = b.cancelUntil !== null && Date.parse(b.cancelUntil) > port.now();
    return (
      <li key={b.id} className="card pad-s row" style={{ alignItems: "flex-start" }}>
        <Icon name={classIcon(type?.icon ?? null)} size={20} style={{ color: "var(--accent)", marginTop: 2 }} />
        <div className="grow">
          {title(b.title, type?.id)} · {when(b.startsAt)}
          {b.spot !== null ? <> · <Mono>{b.spot}</Mono></> : null}
          <div className="tiny">
            {[child !== null ? t("mine.for", { name: child }) : null, [roomOf(b.roomId), placeOf(b.locationId)].filter(Boolean).join(", "), uses(b), b.promoted ? t("mine.fromList") : null].filter(Boolean).join(" · ")}
          </div>
          {b.cancelUntil !== null ? <div className="tiny">{rich(free ? (b.promoted ? "mine.freeNoMark" : "mine.freeUntil") : "mine.freeEnded", { when: f.when(b.cancelUntil) })}</div> : null}
        </div>
        {port.has("book") ? <Btn small aria-label={t("mine.cancelThis", { title: b.title, when: f.when(b.startsAt) })} onClick={() => setCancelling(b)}>{t("mine.cancel")}</Btn> : null}
      </li>
    );
  };
  const offerRow = (w: Waiting, s: Session | undefined) => (
    <div key={w.id} className="card pad-s col" style={{ gap: 8, border: "2px solid var(--accent-2)" }}>
      <div className="row">
        <b className="grow">{s?.title} · {s !== undefined ? when(s.startsAt) : null}</b>
        <Chip tone="t-warn" icon="ticket">{t("mine.offered")}</Chip>
      </div>
      {s !== undefined ? <p className="tiny">{[by(s), roomOf(s.roomId)].filter(Boolean).join(" · ")}{w.spot !== null ? <> · {rich("mine.spot", { spot: w.spot })}</> : null}</p> : null}
      <p><b>{rich("mine.yoursUntil", { time: f.time(w.offerUntil ?? "") })}</b></p>
      <Btn kind="second" icon="ticket" onClick={() => go("claim", w.sessionId)}>{t("mine.take")}</Btn>
      <p className="tiny">{rich("mine.afterThat", { time: f.time(w.offerUntil ?? "") })}</p>
    </div>
  );
  const waitRow = (w: Waiting, s: Session | undefined) => (
    <div key={w.id} className="card pad-s col" style={{ gap: 8, borderColor: "var(--accent)" }}>
      <div className="row">
        <b className="grow">{s?.title}{childName(w.forId) !== null ? ` · ${childName(w.forId)!}` : ""} · {s !== undefined ? when(s.startsAt) : null}</b>
        {w.position > 0 ? <Chip tone="t-acc" icon="hourglass">{rich("mine.place", { place: ordinal(locale, w.position), of: w.of })}</Chip> : null}
      </div>
      {w.cutoffAt !== null ? <p className="tiny">{w.uses === null ? rich("mine.waitOffer", { time: soon(w.cutoffAt) }) : rich(w.way === "pack" ? "mine.waitPack" : "mine.waitPlan", { time: soon(w.cutoffAt), name: <span key="n">{w.uses}</span> })}</p> : null}
      {w.freeUntil !== null ? <p className="tiny">{rich("list.free", { time: f.time(w.freeUntil) })}</p> : null}
      {port.has("list") ? (
        <Btn small kind="quiet" busy={busy === w.id} onClick={() => { setBusy(w.id); port.leaveList(w).then(refreshMine).then(() => say(t("mine.left")), () => say(t("common.notSaved"))).finally(() => setBusy(null)); }}>
          {t("mine.leave")}
        </Btn>
      ) : null}
    </div>
  );
  const pastRow = (b: Booking) => {
    const came = b.state === "attended" || (b.state === "booked" && b.fee === null);
    const missed = b.state === "no_show";
    const fee = me.paidBy !== null || b.fee === null || b.fee.state === "waived" || b.fee.state === "refunded" ? null : b.fee.state === "paid" ? rich("mine.feePaid", { amount: f.money(b.fee.amount) }) : b.fee.state === "unpaid" ? rich("mine.feeOpen", { amount: f.money(b.fee.amount) }) : rich("mine.feeMay", { amount: f.money(b.fee.amount), when: f.when(b.fee.after ?? b.endsAt) });
    const [tone, icon, word] = came ? (["pos", "check", "slot.came"] as const) : missed ? (["warn", "circle-minus", "mine.missed"] as const) : b.state === "late_cancelled" ? (["warn", "calendar-x", "mine.late"] as const) : b.state === "class_cancelled" ? (["fg-muted", "calendar-x", "slot.cancelled"] as const) : (["fg-muted", "calendar-x", "mine.cancelled"] as const);
    return (
      <li key={b.id} className="card pad-s row">
        <Icon name={icon} size={18} style={{ color: `var(--${tone})` }} />
        <span className="grow">
          {title(b.title, typeOf(b)?.id)} · {when(b.startsAt)}
          <span className="tiny" style={{ display: "block" }}>
            {childName(b.forId) !== null ? `${t("mine.for", { name: childName(b.forId)! })} · ` : null}
            {came ? uses(b) : b.state === "class_cancelled" ? t("mine.nothingUsed") : t(missed ? "slot.missed" : b.state === "late_cancelled" ? "mine.lateSub" : "mine.cancelledSub")}
            {b.spot !== null && came ? <> · <Mono>{b.spot}</Mono></> : null}
            {fee !== null ? <> · {fee}</> : null}
          </span>
        </span>
        <Chip tone={tone === "pos" ? "t-pos" : tone === "warn" ? "t-warn" : "t-n"}>{t(word)}</Chip>
      </li>
    );
  };
  const nothing = upcoming.length + waiting.length + offered.length + past.length === 0;
  return (
    <>
      <h1 className="h1">{t("nav.classes")}</h1>
      <Standing port={port} />
      {me.paidBy !== null && packs.length === 0 ? <Note tone="t-acc" icon="gift">{t("book.askGuardian", { name: me.paidBy })}</Note> : null}
      {nothing && near.status === "loading" ? <Loading /> : nothing ? (
        <Nothing
          title={t("mine.none")}
          action={
            <div className="row wrap">
              <Btn small kind="primary" onClick={() => go("timetable")}>{t("mine.find")}</Btn>
              {me.paidBy === null ? <Btn small onClick={() => go("prices")}>{t("price.see")}</Btn> : null}
            </div>
          }
        >
          {me.paidBy === null ? t("mine.noneSub") : null}
        </Nothing>
      ) : (
        <div className="split" style={{ "--split": "minmax(0, 1.5fr) minmax(0, 1fr)", gap: 24 } as React.CSSProperties}>
          <div className="col" style={{ gap: 18 }}>
            {offered.length > 0 ? <section className="col" style={{ gap: 10 }}><h2 className="vh">{t("mine.offered")}</h2>{offered.map((w) => offerRow(w, sessions.get(w.sessionId)))}</section> : null}
            <section className="col" style={{ gap: 10 }}>
              <h2 className="h3">{t("mine.upcoming")}</h2>
              {upcoming.length > 0 ? <ul className="col" style={{ gap: 10 }}>{upcoming.map(upRow)}</ul> : <p className="tiny">{t("mine.noUpcoming")}</p>}
            </section>
            {waiting.length > 0 ? <section className="col" style={{ gap: 10 }}><h2 className="h3">{t("mine.waiting")}</h2>{waiting.map((w) => waitRow(w, sessions.get(w.sessionId)))}</section> : null}
          </div>
          <div className="col" style={{ gap: 18 }}>
            {packs.map((p) => (
              <Note key={p.id} tone="t-acc" icon={p.from === null ? "ticket" : "gift"}>
                <b>{p.from === null ? p.name : t("mine.packFrom", { name: p.name, from: p.from })}</b> · {p.until === null ? rich("mine.packLeft", { n: p.left }) : rich("mine.packLeftUntil", { n: p.left, day: f.date(p.until) })}
                {p.from !== null ? <> {t("mine.askMore", { name: p.from })}</> : null}
              </Note>
            ))}
            {past.length > 0 ? (
              <section className="col" style={{ gap: 10 }}>
                <h2 className="h3">{t("mine.past")}</h2>
                <ul className="col" style={{ gap: 10 }}>{(all ? past : past.slice(0, PAST)).map(pastRow)}</ul>
                {past.length > PAST && !all ? <Btn small kind="quiet" onClick={() => setAll(true)}>{t("mine.more", { n: past.length - PAST })}</Btn> : null}
              </section>
            ) : null}
            {port.has("feed") ? <Btn icon="calendar-plus" onClick={() => setFeed(true)}>{t("feed.title")}</Btn> : null}
            {me.paidBy !== null ? <p className="tiny">{t("mine.teen", { name: me.paidBy })}</p> : null}
          </div>
        </div>
      )}
      {cancelling !== null ? <CancelSheet port={port} house={house} booking={cancelling} session={sessions.get(cancelling.sessionId) ?? null} onClose={() => setCancelling(null)} /> : null}
      {feed ? <FeedSheet port={port} onClose={() => setFeed(false)} /> : null}
    </>
  );
}
