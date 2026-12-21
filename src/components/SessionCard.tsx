/** A class as the timetable and the class page show it, and the one button it has. */
import { useMemo } from "react";

import { firstOf, type House, type Session } from "../data/port.ts";
import { hrefOf } from "../app/address.ts";
import { useI18n } from "../i18n/index.tsx";
import { ordinal } from "../i18n/ordinal.ts";
import { useFormat } from "../i18n/useFormat.tsx";
import { slotOf, type Eyes, type Slot } from "../lib/slot.ts";
import { app, go, useApp } from "../state/app.ts";
import { Btn, Chip, Go, Mono } from "./ui.tsx";

export function useEyes(): Eyes {
  const { port, me, mine, forId } = useApp((s) => s);
  return useMemo(() => ({ now: port?.now() ?? 0, me, forId, bookings: mine.bookings, waiting: mine.waiting }), [port, me, forId, mine]);
}
export const openSheet = (sessionId: string): void => app.set({ sheet: sessionId });

/** "with Ole (sub)". */
export function useWith(house: House): (s: Session) => string | null {
  const { t } = useI18n();
  return (s) => {
    const who = house.instructors.find((i) => i.id === s.instructorId);
    return who === undefined ? null : t(s.sub ? "slot.withSub" : "slot.with", { name: firstOf(who.name) });
  };
}

export function SlotAct({ slot, session }: { slot: Slot; session: Session }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const { port, me } = useApp((s) => s);
  const what = { title: session.title, when: f.when(session.startsAt) };
  switch (slot.kind) {
    case "cancelled":
      return <Chip tone="t-danger" icon="calendar-x" wrap>{t("slot.cancelled")}</Chip>;
    case "ended":
      if (slot.booking === null) return <span className="tiny">{t("slot.ended")}</span>;
      return slot.booking.state === "no_show" ? <Chip tone="t-warn" icon="circle-minus">{t("slot.missed")}</Chip> : <Chip tone="t-pos" icon="check">{t("slot.came")}</Chip>;
    case "started":
      return <span className="tiny">{t("slot.started")}</span>;
    case "booked": {
      const child = me?.children.find((c) => c.id === slot.booking.forId);
      return (
        <Chip tone="t-pos" icon="circle-check" wrap>
          {child === undefined ? t("slot.booked") : t("slot.bookedFor", { name: firstOf(child.name) })}
          {slot.booking.spot !== null ? <> · <Mono>{slot.booking.spot}</Mono></> : null}
        </Chip>
      );
    }
    case "waiting":
      return <Chip tone="t-acc" icon="hourglass" wrap>{rich("slot.waiting", { place: ordinal(locale, slot.place.position) })}</Chip>;
    case "offered":
      return (
        <Btn small wide kind="second" icon="ticket" className="btn-slot" onClick={() => go("claim", session.id)}>
          {rich("slot.offered", { time: f.time(slot.place.offerUntil ?? session.startsAt) })}
        </Btn>
      );
    case "not-open":
      return (
        <Btn small wide icon="calendar-clock" className="btn-slot" aria-disabled="true">
          {rich(slot.early ? "slot.opensForYou" : "slot.opens", { when: f.when(slot.at) })}
        </Btn>
      );
    case "full":
      if (port?.has("list") !== true) return <Chip tone="t-warn">{t("slot.full")}</Chip>;
      return (
        <Btn small wide icon="users-round" className="btn-slot" aria-label={`${t("slot.join", { n: slot.waiting })}: ${what.title}, ${what.when}`} onClick={() => openSheet(session.id)}>
          {rich("slot.join", { n: slot.waiting })}
        </Btn>
      );
    case "full-no-list":
      return <Chip tone="t-warn">{t("slot.full")}</Chip>;
    case "book":
      return (
        <>
          {slot.left !== null ? <Chip tone="t-warn">{rich("slot.left", { n: slot.left })}</Chip> : null}
          {port?.has("book") === true ? (
            <Btn small wide kind="primary" className="btn-slot" aria-label={t("slot.bookThis", what)} onClick={() => openSheet(session.id)}>
              {t("slot.book")}
            </Btn>
          ) : null}
        </>
      );
  }
}

export function SessionCard({ session: s, house }: { session: Session; house: House }) {
  const f = useFormat();
  const slot = slotOf(s, useEyes());
  const by = useWith(house)(s);
  const room = house.rooms.find((r) => r.id === s.roomId)?.name;
  const past = slot.kind === "ended" || slot.kind === "started" || slot.kind === "cancelled";
  return (
    <article className="card sess" data-past={past} data-off={slot.kind === "cancelled"} data-slot-kind={slot.kind}>
      <div className="sess-time">
        <b className="m">{f.time(s.startsAt)}</b>
        <span className="tiny m">
          <span className="sess-dash">–</span>
          {f.time(s.endsAt)}
        </span>
      </div>
      <div className="sess-body">
        <Go className="sess-name" href={hrefOf("type", s.typeId)} onGo={() => go("type", s.typeId)}>
          {s.title}
        </Go>
        <span className="tiny sess-who">
          {by !== null ? <span>{by}</span> : null}
          {room !== undefined ? <span>{room}</span> : null}
        </span>
        <div className="sess-act">
          <SlotAct slot={slot} session={s} />
        </div>
      </div>
    </article>
  );
}
