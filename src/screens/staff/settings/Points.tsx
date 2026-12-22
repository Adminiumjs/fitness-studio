/**
 * The points a studio has checked by somebody in its own country: what the app does, why it may be different for them,
 * and what we chose. The country's own first. Nothing waits for them, and nothing is sent from here: a suggestion is an
 * issue on GitHub that the owner reads and sends themself.
 */
import type { ReactNode } from "react";

import { Btn, Chip, Icon, Note } from "../../../components/ui.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import { matchLanguage } from "../../../i18n/locale.ts";
import { countryOf, issueFor, pointsFor, type Point } from "../../../legal/points.ts";
import { goStaff } from "../../../staff/state.ts";
import { APP_KEY, type StaffView } from "../../../surface-nav.ts";
import FOLDER from "../../../../translations/index.json" with { type: "json" };
import { jumpTo } from "./jump.ts";

const LOCKED: readonly string[] = FOLDER.locked;

/** Where a setting is changed: a part of this page, or another page. */
const PART: Record<string, string> = { "settings.fee_amount": "fee", "settings.fee_on": "fee", "settings.strikes_block_days": "marks", "settings.hand_till": "hand", "settings.vat_rate": "studio" };
const PAGE: Record<string, StaffView> = { membership_plans: "pricelist", instructors: "instructors" };
/** What a press on "Go to the setting" does, or null where the app has no such place. */
export function wayTo(where: string): (() => void) | null {
  const ref = where.replace(/^setting:/, "");
  const [part, page] = [PART[ref], PAGE[ref.split(".")[0]!]];
  return part !== undefined ? () => jumpTo(part) : page !== undefined ? () => goStaff(page) : null;
}

export default function Points({ country, profile }: { country: string; profile: string }) {
  const { t, locale } = useI18n();
  const code = countryOf(country, profile);
  const { here, everywhere } = pointsFor(code);
  const list = (title: string, points: Point[]) => (points.length === 0 ? null : (
    <>
      <h4 className="eyebrow">{title}</h4>
      <ul className="col" style={{ gap: 8 }}>{points.map((p) => <li key={p.key}><One point={p} /></li>)}</ul>
    </>
  ));
  return (
    <section className="col" style={{ gap: 10 }} aria-labelledby="points-title">
      <h3 className="lbl" id="points-title">{t("points.title")}</h3>
      <Note tone="t-warn" icon="triangle-alert">{t("points.sub")}</Note>
      <p className="tiny">{t("points.public")}</p>
      {code === null ? null : list(t("points.here", { country: new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code }), here)}
      {list(t("points.everywhere"), everywhere)}
    </section>
  );
}

const Out = ({ to, children }: { to: string; children: ReactNode }) => <a className="btn btn-sm" href={to} target="_top"><Icon name="external-link" size={16} />{children}</a>;

function One({ point: p }: { point: Point }) {
  const { t, locale } = useI18n();
  const language = matchLanguage(locale) ?? "en-US";
  const where = p.where ?? [];
  const about = (kind: string) => where.some((w) => w.startsWith(kind));
  const keys = where.filter((w) => w.startsWith("words:")).map((w) => w.split(":").slice(2).join(":"));
  // Words the law gives, or that a record repeats, are changed for everybody or not at all.
  const word = keys.find((key) => !LOCKED.includes(key));
  const setting = where.find((w) => w.startsWith("setting:"));
  const way = setting === undefined ? null : wayTo(setting);
  return (
    <details className="s-point">
      <summary>
        <b className="grow">{p.title[language]}</b>
        <Chip>{t(p.ask === "tax" ? "points.tax" : "points.lawyer")}</Chip>
        <Icon name="chevron-down" size={16} />
      </summary>
      <div className="col" style={{ gap: 10 }}>
        <dl>
          <dt>{t("points.does")}</dt><dd>{p.does[language]}</dd>
          <dt>{t("points.why")}</dt><dd>{p.why[language]}</dd>
          <dt>{t("points.choice")}</dt><dd>{p.choice[language]}</dd>
        </dl>
        {keys.length > 0 && word === undefined ? <p className="tiny">{t("points.fixed")}</p> : null}
        <div className="row wrap">
          {about("legal:") ? <Out to="/studio/legal">{t("points.toLegal")}</Out> : null}
          {word === undefined ? null : <Out to={`/studio/translations/${encodeURIComponent(`app:${APP_KEY}`)}/${language}?q=${encodeURIComponent(word)}`}>{t("points.toWords")}</Out>}
          {about("email:") ? <Out to="/email-templates">{t("points.toEmail")}</Out> : null}
          {way === null ? null : <Btn small icon="settings" onClick={way}>{t("points.toSetting")}</Btn>}
          <a className="btn btn-sm" href={issueFor(p, language, { mine: t("points.mine"), note: t("points.issueNote") })} target="_blank" rel="noopener noreferrer"><Icon name="external-link" size={16} />{t("points.suggest")}</a>
        </div>
      </div>
    </details>
  );
}
