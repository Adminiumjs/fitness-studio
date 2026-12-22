/**
 * The prices: what one class, a pack and a membership cost, with every fixed cost, the minimum term and what it comes to
 * in all, said before anybody presses anything. Whoever is young enough to have their guardian pay sees none of it.
 */
import type { ReactNode } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { SoldBy } from "../../components/parts.tsx";
import { Loading, Nothing, Offline } from "../../components/States.tsx";
import { Btn, Card, Chip, Icon, Note } from "../../components/ui.tsx";
import type { PackProduct, Plan, PriceList, Service } from "../../data/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { coverOf, lifeOf, packCover, rhythm, whereOf } from "../../lib/plan.ts";
import { go, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";

export default function Prices({ port, studio, house }: MemberScreenProps) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const me = useApp((s) => s.me);
  const read = useAsync(() => port.prices(), [port]);
  if (me?.paidBy != null)
    return (
      <>
        <h1 className="h1">{t("nav.prices")}</h1>
        <Nothing icon="gift" title={t("price.teen", { name: me.paidBy })}>{t("mine.teen", { name: me.paidBy })}</Nothing>
      </>
    );
  if (read.status === "error") return <Offline error={read.error} onRetry={read.reload} />;
  if (read.status !== "ready") return <Loading />;
  const prices: PriceList = read.value;
  const intro = prices.packs.filter((p) => p.intro);
  const packs = prices.packs.filter((p) => !p.intro);

  const packCard = (p: PackProduct) => (
    <article key={p.id} className="card pad col" style={{ gap: 8, ...(p.intro ? { border: "2px solid var(--accent-2)" } : {}) }}>
      {p.intro ? <Chip tone="t-warn" icon="sparkles">{t("price.intro")}</Chip> : null}
      <h3 className="h3">{p.name}</h3>
      <p><b className="m big">{f.money(p.price)}</b></p>
      <p className="tiny">{[t("price.classes", { n: p.classes }), t("price.validFromFirst", { life: lifeOf(p.validDays, f) }), packCover(p, t), whereOf(p.locations, house, t, locale)].join(" · ")}</p>
      {p.description !== null ? <p className="tiny" dir="auto">{p.description}</p> : null}
      {p.intro ? <p className="tiny">{t("price.introFor")}</p> : null}
      <span className="grow" />
      {port.has("sell") && (!p.intro || port.has("intro")) ? <Btn wide kind={p.intro ? "second" : "plain"} aria-label={t("price.buyThis", { name: p.name })} onClick={() => go("join", `k-${p.id}`)}>{t("price.buy")}</Btn> : null}
    </article>
  );
  const planCard = (p: Plan, first: boolean) => {
    const monthly = p.period === "month" && p.every === 1;
    const lines: ReactNode[] = [
      p.joiningFee !== null ? rich("price.joiningFee", { amount: f.money(p.joiningFee) }) : t("price.noJoiningFee"),
      p.minimum !== null ? t("price.minimum", { term: f.count(p.minimum * p.every, p.period) }) : t("price.noMinimum"),
      p.minimumTotal !== null ? rich("price.minimumTotal", { amount: <b key="a" className="m">{f.money(p.minimumTotal)}</b> }) : null,
      monthly ? t(p.minimum !== null ? "price.thenMonthly" : "price.monthly") : t("price.renews"),
      coverOf(p, house, t, locale),
      p.guardiansOnly ? t("price.guardians") : null,
      whereOf(p.locations, house, t, locale),
      p.pause !== null && port.has("pause") ? t(p.pause.fee === null ? "price.pauseFree" : "price.pause", { n: p.pause.perYear, length: p.pause.min === p.pause.max ? f.count(p.pause.max * p.every, p.period) : `${String(p.pause.min * p.every)}–${f.count(p.pause.max * p.every, p.period)}`, fee: f.money(p.pause.fee ?? 0) }) : null,
      p.pause?.movesTerm === true && p.minimum !== null ? t("price.pauseMoves") : null,
    ].filter((x) => x !== null);
    return (
      <article key={p.id} className="card pad col" style={{ gap: 10, ...(first ? { border: "2px solid var(--accent)" } : {}) }}>
        <h3 className="h2">{p.name}</h3>
        <p><b className="m" style={{ fontSize: 24 }}>{f.money(p.price)}</b> <span className="tiny">{rhythm(p, t, f)}</span></p>
        {p.description !== null ? <p className="tiny" dir="auto">{p.description}</p> : null}
        <ul className="col" style={{ gap: 5, fontSize: 13.5 }}>
          {lines.map((l, i) => (
            <li key={i} className="row" style={{ gap: 8, alignItems: "flex-start" }}>
              <Icon name="check" size={15} style={{ color: "var(--pos)", marginTop: 3 }} />
              <span>{l}</span>
            </li>
          ))}
        </ul>
        <span className="grow" />
        {port.has("join") ? <Btn wide kind={first ? "primary" : "plain"} aria-label={t("price.joinThis", { name: p.name })} onClick={() => go("join", `p-${p.id}`)}>{t(p.guardiansOnly ? "price.joinChild" : "price.join")}</Btn> : null}
      </article>
    );
  };
  const how = (s: Service) => t(`service.${s}.way`);
  const sec = (title: string, sub: ReactNode, inner: ReactNode) => (
    <section className="col">
      <div>
        <h2 className="h2">{title}</h2>
        {sub !== null ? <p className="sub">{sub}</p> : null}
      </div>
      {inner}
    </section>
  );
  const single = prices.dropIns.length === 0 ? null : (
    <Card>
      <h3 className="h3">{t("price.dropIns")}</h3>
      <ul>
        {prices.dropIns.map((d) => (
          <li key={d.id} className="row" style={{ padding: "10px 0", borderTop: "1px solid var(--border)" }}>
            <span className="grow">
              <b>{d.name}</b>
              <span className="tiny" style={{ display: "block" }}>{t(d.deskOnly ? "price.atDesk" : "price.oneClass")}</span>
            </span>
            <b className="m">{f.money(d.price)}</b>
          </li>
        ))}
      </ul>
    </Card>
  );
  return (
    <>
      <div>
        <h1 className="h1">{t("nav.prices")}</h1>
        <SoldBy studio={studio} />
      </div>
      {port.has("sell") && port.has("join") ? null : <Note>{rich("state.waiting", { contact: studio.email ?? studio.name })}</Note>}
      {intro.length > 0 || single !== null ? sec(t("price.newHere"), null, <div className="cards" style={{ "--cards": intro.length > 0 ? "minmax(0, 1fr) minmax(0, 2fr)" : "1fr" } as React.CSSProperties}>{intro.slice(0, 1).map(packCard)}{single}</div>) : null}
      {packs.length > 0 ? sec(t("price.packs"), t("price.packsSub"), <div className="cards">{packs.map(packCard)}</div>) : null}
      {prices.plans.length > 0 ? sec(t("price.memberships"), prices.services.length > 0 ? t("price.paidBy", { ways: new Intl.ListFormat(locale, { type: "disjunction" }).format(prices.services.map(how)) }) : null, <div className="cards">{prices.plans.map((p, i) => planCard(p, i === 0))}</div>) : null}
      {prices.giftCardYears !== null ? (
        <Card>
          <div className="row">
            <Icon name="gift" size={22} style={{ color: "var(--accent)" }} />
            <span className="grow">
              <b>{t("price.giftCards")}</b>
              <span className="tiny" style={{ display: "block" }}>{t("price.giftCardsSub", { years: f.count(prices.giftCardYears, "year") })}</span>
            </span>
          </div>
        </Card>
      ) : null}
    </>
  );
}
