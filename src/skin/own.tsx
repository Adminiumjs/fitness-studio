/** The page's own drawing of each slot: what every studio without a skin package of its own shows, whatever its look. */
import type { ComponentType } from "react";

import { hrefOf } from "../app/address.ts";
import { Go, Icon } from "../components/ui.tsx";
import { useI18n } from "../i18n/index.tsx";
import { go } from "../state/app.ts";
import { Nav, Tools } from "./hosts.tsx";
import type { SlotId, SlotProps } from "./props.ts";

export function Brand({ name, logo }: SlotProps["header"]["brand"]) {
  const { t } = useI18n();
  return (
    <Go href={hrefOf("timetable")} onGo={() => go("timetable")} className="m-brand" aria-label={t("shell.home", { studio: name })}>
      <span className="logo" aria-hidden="true">
        {logo !== null ? <img src={logo.url} alt="" /> : <Icon name="sun" size={18} />}
      </span>
      <span dir="auto">{name}</span>
    </Go>
  );
}

function Header({ brand }: SlotProps["header"]) {
  return (
    <div className="m-head">
      {brand.name === "" ? null : <Brand {...brand} />}
      <Nav />
      <span style={{ flex: 1 }} />
      <Tools />
    </div>
  );
}
const Announcement = ({ text }: SlotProps["announcement"]) => (
  <div className="m-ann" role="note">
    <Icon name="megaphone" size={15} />
    <span dir="auto">{text}</span>
  </div>
);
const Footer = ({ places, email, emailText }: SlotProps["footer"]) => (
  <div className="m-foot-places">
    {places.map((l) => (
      <span key={l.name}>
        <b>{l.name}</b>
        {l.address !== null ? ` · ${l.address}` : null}
      </span>
    ))}
    {email !== null ? <a href={email}>{emailText}</a> : null}
  </div>
);
export const OWN: { [K in SlotId]: ComponentType<SlotProps[K]> } = { header: Header, announcement: Announcement, footer: Footer };
