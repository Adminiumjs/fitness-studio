/** One kind of class: what it is, what to bring, who teaches it, when it is next, where, and the ways to come. */
import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { hrefOf } from "../../app/address.ts";
import { Cover, PlaceCard, SoldBy } from "../../components/parts.tsx";
import { SlotAct, useEyes, useWith } from "../../components/SessionCard.tsx";
import { Loading, Nothing, Offline } from "../../components/States.tsx";
import { Avatar, Card, Chip, Go, Mono } from "../../components/ui.tsx";
import { addDays, dayIn } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { slotOf } from "../../lib/slot.ts";
import { go, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { BookSheet } from "./BookSheet.tsx";
import { NotFound } from "./NotFound.tsx";

/** How far ahead the page looks, and how many classes it lists. */
const DAYS = 20;
const NEXT = 6;

export default function ClassPage({ port, studio, house, rest }: MemberScreenProps) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const { me, mine, sheet, forId } = useApp((s) => s);
  const eyes = useEyes();
  const by = useWith(house);
  const type = house.types.find((x) => x.id === rest);
  const today = dayIn(new Date(port.now()).toISOString(), studio.zone);
  const read = useAsync(() => port.sessions(today, addDays(today, DAYS)), [port, today, me, mine]);
  const prices = useAsync(() => port.prices(), [port]);
  if (type === undefined) return <NotFound />;
  const all = read.status === "ready" ? read.value.filter((s) => s.typeId === type.id && s.state === "planned" && Date.parse(s.endsAt) > port.now()) : [];
  const places = house.locations.filter((l) => all.some((s) => s.locationId === l.id));
  const rooms = house.rooms.filter((r) => all.some((s) => s.roomId === r.id));
  const teachers = house.instructors.filter((i) => all.some((s) => s.instructorId === i.id));
  const intro = prices.status === "ready" && type.kind === "class" ? prices.value.packs.find((p) => p.intro) : undefined;
  const names = (list: string[]) => new Intl.ListFormat(locale, { type: "conjunction" }).format(list);
  return (
    <div className="split" style={{ "--split": "minmax(0, 1fr) 380px", gap: 28 } as React.CSSProperties}>
      <div className="col">
        <div className="card" style={{ overflow: "hidden" }}>
          <Cover icon={type.icon} picture={type.picture} level={type.level} tall />
          <div className="pad col">
            <div className="row wrap" style={{ gap: 6 }}>
              {type.level !== null ? <Chip>{type.level}</Chip> : null}
              <Chip icon="clock">{t("type.minutes", { n: type.minutes })}</Chip>
              {rooms.map((r) => <Chip key={r.id} icon="door-open">{r.name}</Chip>)}
            </div>
            <h1 className="h1">{type.name}</h1>
            {type.about !== null ? <p className="sub" dir="auto">{type.about}</p> : null}
          </div>
        </div>
        {type.bring !== null ? (
          <Card>
            <h2 className="h3">{t("type.bring")}</h2>
            <p dir="auto">{type.bring}</p>
          </Card>
        ) : null}
        {teachers.length > 0 ? (
          <Card>
            <h2 className="h3">{t("type.instructors")}</h2>
            {teachers.map((i) => (
              <div key={i.id} className="row">
                <Avatar name={i.name} photo={i.photo} size={38} />
                <span>
                  <b>{i.name}</b>
                  <span className="tiny" style={{ display: "block" }}>
                    {i.teaches !== null ? <><span style={{ textTransform: "capitalize" }}>{i.teaches}</span> · </> : null}
                    {names(places.filter((l) => read.status === "ready" && read.value.some((s) => s.instructorId === i.id && s.locationId === l.id)).map((l) => l.name))}
                  </span>
                </span>
              </div>
            ))}
          </Card>
        ) : null}
        <Card>
          <h2 className="h3">{t("type.next")}</h2>
          {places.length === 1 && house.locations.length > 1 ? <p className="tiny">{t("type.onlyAt", { name: places[0]!.name })}</p> : null}
          {read.status === "error" ? <Offline error={read.error} onRetry={read.reload} /> : read.status !== "ready" ? <Loading /> : all.length === 0 ? <Nothing title={t("type.none")}>{t("type.noneSub")}</Nothing> : (
            <ul>
              {all.slice(0, NEXT).map((s) => (
                <li key={s.id} className="next-row">
                  <span className="next-when"><Mono>{f.when(s.startsAt)}</Mono></span>
                  <span className="grow tiny">
                    {by(s)}
                    {" · "}
                    {house.rooms.find((r) => r.id === s.roomId)?.name}
                    {places.length > 1 ? `, ${house.locations.find((l) => l.id === s.locationId)?.name ?? ""}` : ""}
                  </span>
                  <span className="next-act"><SlotAct slot={slotOf(s, eyes)} session={s} /></span>
                </li>
              ))}
            </ul>
          )}
          <Go href={hrefOf("timetable")} onGo={() => go("timetable")}>{t("type.toTimetable")}</Go>
        </Card>
      </div>
      <aside className="col">
        {places.map((l) => <PlaceCard key={l.id} place={l} />)}
        {type.kind === "class" && me?.paidBy == null ? (
          <Card>
            <h2 className="h3">{t("type.ways")}</h2>
            {type.dropIn !== null ? <p>{rich("type.dropIn", { price: <b key="p" className="m">{f.money(type.dropIn.price)}</b> })}</p> : null}
            <p className="tiny">
              {t("type.orHold")}
              {intro !== undefined ? <> {rich("type.intro", { name: <span key="n">{intro.name}</span>, price: f.money(intro.price) })}</> : null}
            </p>
            <Go href={hrefOf("prices")} onGo={() => go("prices")}>{t("price.see")}</Go>
            <SoldBy studio={studio} />
          </Card>
        ) : null}
      </aside>
      {sheet !== null ? <BookSheet key={`${sheet}-${forId ?? ""}`} port={port} studio={studio} house={house} sessionId={sheet} onPrices={() => go("prices")} /> : null}
    </div>
  );
}
