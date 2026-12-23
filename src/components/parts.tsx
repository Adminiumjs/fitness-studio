/** Parts several member screens share: a class's cover, whose prices these are, a place's address, a class's head line. */
import { FULL_STOP, noWithdrawalLine } from "@adminiumjs/legal-kit";

import type { Location, Session } from "../data/port.ts";
import type { House, Studio } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { matchLanguage } from "../i18n/locale.ts";
import { useFormat } from "../i18n/useFormat.tsx";
import { classIcon } from "./icons.ts";
import { useWith } from "./SessionCard.tsx";
import { Card, Chip, Icon, Mono } from "./ui.tsx";

/** A class's picture; where it has none, its icon on a soft ground of the look's accent. */
export const Cover = ({ icon, picture, level, tall = false }: { icon: string | null; picture: string | null; level: string | null; tall?: boolean }) => (
  <div className={`cover${tall ? " tall" : ""}`} aria-hidden="true">
    {picture !== null ? <img src={picture} alt="" loading="lazy" /> : <Icon name={classIcon(icon)} size={tall ? 56 : 40} />}
    {level !== null ? <span className="cover-chip"><Chip>{level}</Chip></span> : null}
  </div>
);

/** Every price says who sells it and that the tax is in it. */
export function SoldBy({ studio }: { studio: Studio }) {
  const { t } = useI18n();
  return <p className="tiny">{studio.vatRate > 0 ? t("price.soldBy", { studio: studio.name, rate: studio.vatRate }) : t("price.soldByNoTax", { studio: studio.name })}</p>;
}

/** Beside the price of one class: bought for a set date, it can't be withdrawn from. The buyer is told before they pay; US law has no such right to speak of. */
export function SetDateLine({ studio }: { studio: Studio }) {
  const { locale } = useI18n();
  const language = matchLanguage(locale) ?? "en-US";
  return studio.profile === "us" ? null : <p className="tiny">{noWithdrawalLine("leisureSetDate", language) + FULL_STOP[language]}</p>;
}

export function PlaceCard({ place }: { place: Location }) {
  const row = { gap: 8, alignItems: "flex-start" } as const;
  const mark = { marginTop: 3, color: "var(--accent)" } as const;
  return (
    <Card>
      <h3 className="h3">{place.name}</h3>
      {place.address !== null ? <p className="row" style={row}><Icon name="map-pin" style={mark} /><span>{place.address}</span></p> : null}
      {place.phone !== null ? <p className="row" style={row}><Icon name="phone" style={mark} /><a href={`tel:${place.phone.replace(/\s/g, "")}`} style={{ color: "inherit" }}><Mono>{place.phone}</Mono></a></p> : null}
      {place.directions !== null ? <p className="row" style={row}><Icon name="compass" style={mark} /><span dir="auto">{place.directions}</span></p> : null}
      {place.email !== null ? <p className="tiny"><a href={`mailto:${place.email}`} style={{ color: "inherit", fontWeight: 400 }}>{place.email}</a></p> : null}
    </Card>
  );
}

/** A class at the head of a sheet: what, when, where, with whom. */
export function SessionHead({ session, house }: { session: Session; house: House }) {
  const f = useFormat();
  const by = useWith(house)(session);
  const room = house.rooms.find((r) => r.id === session.roomId)?.name;
  const place = house.locations.find((l) => l.id === session.locationId)?.name;
  return (
    <div className="row" style={{ alignItems: "flex-start" }}>
      <Icon name={classIcon(house.types.find((x) => x.id === session.typeId)?.icon ?? null)} size={22} style={{ color: "var(--accent)", marginTop: 2 }} />
      <div className="grow">
        <b style={{ fontSize: 16 }}>{session.title}</b>
        <div className="tiny">
          <Mono>{f.slot(session.startsAt, session.endsAt)}</Mono>
          <br />
          {[room, place].filter((x) => x !== undefined).join(", ")}
          {by !== null ? ` · ${by}` : ""}
        </div>
      </div>
    </div>
  );
}
