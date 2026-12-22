/**
 * Joining a plan, buying a pack, and a purchase the desk prepared: one page each, ending in the contract's button.
 *
 * What the contract would be is Adminium's answer (`JoinTerms`): when it starts with and without an early start, what is
 * charged first and when, until when the minimum term runs. The early start is offered unticked and the page says what
 * either choice means. The key facts stand right above the button, and the button says that it costs money. Health
 * answers have their own consent, unticked, and nothing depends on it.
 *
 * The facts differ by the country whose rules the studio chose: the United Kingdom's list what renews, how to end it and
 * when a reminder comes; the United States' what renews and how to end it; everybody else's the fourteen days.
 */
import { useState, type ReactNode } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { hrefOf } from "../../app/address.ts";
import { BornQuestion } from "../../components/BornQuestion.tsx";
import { isFullName, RulesList, RulesWords } from "../../components/HouseRules.tsx";
import { KeyFacts, type Fact } from "../../components/KeyFacts.tsx";
import { SoldBy } from "../../components/parts.tsx";
import { Loading, Nothing, Offline } from "../../components/States.tsx";
import { Avatar, Btn, Card, Check, Chip, Go, Icon, Note, Radio, TextField } from "../../components/ui.tsx";
import { firstOf, Refused, type JoinDone, type JoinInput, type JoinTerms, type PackProduct, type Plan, type Service } from "../../data/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { ordinal } from "../../i18n/ordinal.ts";
import { coverOf, lifeOf, packCover, rhythm, whereOf } from "../../lib/plan.ts";
import { go, refreshMine, signInThen, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { NotFound } from "./NotFound.tsx";

const what = (rest: string | null): JoinInput["what"] | null => {
  const [kind, id] = [rest?.slice(0, 2), rest?.slice(2) ?? ""];
  return id === "" ? null : kind === "p-" ? { plan: id } : kind === "k-" ? { pack: id } : kind === "l-" ? { link: id } : null;
};

export default function Join({ port, studio, house, rest }: MemberScreenProps) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const { me, forId } = useApp((s) => s);
  const thing = what(rest);
  const prices = useAsync(() => port.prices(), [port]);
  const list = prices.status === "ready" ? prices.value : null;
  const childrenOnly = thing !== null && "plan" in thing && list?.plans.find((p) => p.id === thing.plan)?.guardiansOnly === true;
  const [picked, setPicked] = useState<string | null>(forId);
  const who = childrenOnly ? (me?.children.find((c) => c.id === picked)?.id ?? me?.children[0]?.id ?? null) : picked;
  const child = me?.children.find((c) => c.id === who) ?? null;
  const terms = useAsync(async () => (thing === null || list === null || me === null ? null : port.joinTerms({ what: thing, forId: who })), [port, rest, who, me?.id, list !== null]);
  const [early, setEarly] = useState(false);
  const [service, setService] = useState<Service | null>(null);
  const [name, setName] = useState("");
  const [unsigned, setUnsigned] = useState(false);
  const [read, setRead] = useState(false);
  const [health, setHealth] = useState(false);
  const [mandate, setMandate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReactNode>(null);
  const [done, setDone] = useState<{ made: JoinDone & { kind: "done" }; terms: JoinTerms } | null>(null);

  if (thing === null) return <NotFound />;
  const title = t(thing !== null && "plan" in thing ? "join.title" : "join.buy");
  if (me === null)
    return (
      <div className="narrow col" style={{ alignItems: "flex-start" }}>
        <h1 className="h1">{title}</h1>
        <p className="sub">{t("join.signIn")}</p>
        <Btn kind="primary" onClick={() => signInThen("join", rest)}>{t("nav.signIn")}</Btn>
      </div>
    );
  if (me.paidBy !== null) return <Nothing icon="gift" title={t("price.teen", { name: me.paidBy })}>{t("mine.teen", { name: me.paidBy })}</Nothing>;
  if (prices.status === "error" || terms.status === "error") return <Offline error={prices.status === "error" ? prices.error : terms.status === "error" ? terms.error : null} onRetry={() => { prices.reload(); terms.reload(); }} />;
  if (terms.status === "waiting") return <Note>{rich("state.waiting", { contact: studio.email ?? studio.name })}</Note>;
  if (childrenOnly && me.children.length === 0)
    return (
      <div className="narrow col">
        <h1 className="h1">{title}</h1>
        <Nothing icon="baby" title={t("join.childFirst")} action={<Btn small kind="primary" onClick={() => go("family")}>{t("join.childAdd")}</Btn>}>{t("join.childFirstSub")}</Nothing>
      </div>
    );
  if (list === null || terms.status !== "ready") return <Loading />;
  const x = terms.value;
  if (x === null) return <NotFound />;
  const plan = x.kind === "plan" ? list.plans.find((p) => p.id === x.id) : undefined;
  const pack = x.kind === "pack" ? list.packs.find((p) => p.id === x.id) : undefined;
  const offer: Plan | PackProduct | undefined = plan ?? pack;
  if (offer === undefined) return <NotFound />;

  if (x.minor) return <Nothing icon="users-round" title={t("join.minor")}>{t("join.minorSub")}</Nothing>;
  if (x.askBorn)
    return (
      <div className="narrow col">
        <h1 className="h1">{offer.name}</h1>
        <BornQuestion port={port} forId={null} name={null} why="buy" onKept={terms.reload} />
      </div>
    );
  if (done !== null)
    return (
      <div className="narrow col">
        <h1 className="h1">{t(done.terms.kind === "plan" ? "join.doneTitle" : "join.doneBuy", { name: offer.name })}</h1>
        <Note tone="t-pos" icon="circle-check" live>{rich(done.terms.kind === "plan" ? "join.doneStarts" : "join.doneUsable", { day: f.day(done.made.startsOn) })}</Note>
        {health ? <Note icon="info">{t("join.healthNext")}</Note> : null}
        <div className="row wrap">
          <Btn kind="primary" onClick={() => go("membership")}>{t("join.toMembership")}</Btn>
          <Btn onClick={() => go("timetable")}>{t("state.toTimetable")}</Btn>
        </div>
      </div>
    );

  const pay = x.services.find((s) => s.service === service) ?? x.services[0];
  const starts = early || !x.asksEarly;
  const dates = starts ? x.early : x.later;
  const serviceName = pay === undefined ? "" : pay.service === null ? "" : t(`service.${pay.service}.name`);

  const send = async () => {
    if (pay === undefined) return;
    setBusy(true);
    setProblem(null);
    try {
      const made = await port.join({ what: thing, forId: who }, { service: pay.service, early: starts, signature: x.rules === null ? null : name.trim(), health: x.health ? health : null });
      if (made.kind === "pay") {
        window.location.assign(made.url);
        return;
      }
      await refreshMine();
      setDone({ made, terms: x });
      window.scrollTo?.(0, 0);
    } catch (error) {
      setMandate(false);
      setProblem(t(error instanceof Refused ? "join.refused" : "common.notSaved"));
      terms.reload();
    } finally {
      setBusy(false);
    }
  };
  const press = () => {
    if (x.rules !== null && !isFullName(name)) {
      setUnsigned(true);
      setProblem(t("join.signFirst"));
      return;
    }
    if (pay?.service === "gocardless") {
      setMandate(true);
      window.scrollTo?.(0, 0);
    } else void send();
  };

  if (mandate && pay !== undefined)
    return (
      <div className="card-narrow col" style={{ gap: 14 }}>
        <h1 className="h2">{t("mandate.title")}</h1>
        <Note icon="landmark"><b>{t("mandate.sub")}</b></Note>
        <div>
          <p className="line"><span className="grow">{t("mandate.first")}</span><span>{plan?.joiningFee != null ? rich("mandate.firstWithFee", { amount: f.money(dates.firstCharge.amount) }) : <b className="m">{f.money(dates.firstCharge.amount)}</b>}</span></p>
          {plan !== undefined ? <p className="line"><span className="grow">{t("mandate.then")}</span><span><b className="m">{f.money(x.price)}</b> {rhythm(plan, t, f)}</span></p> : null}
          <p className="line"><span className="grow">{t("mandate.notice")}</span><span>{t("mandate.noticeSub", { days: f.count(pay.noticeDays ?? 0, "day") })}</span></p>
        </div>
        {problem !== null ? <Note tone="t-warn" icon="circle-alert" alert>{problem}</Note> : null}
        <Btn kind="primary" wide icon="external-link" busy={busy} onClick={() => void send()}>{t("mandate.go", { service: serviceName })}</Btn>
        <Btn kind="quiet" wide onClick={() => setMandate(false)}>{t("common.back")}</Btn>
        {plan?.pause != null && !pay.pause ? <p className="tiny">{t("service.noPause", { service: serviceName })}</p> : null}
      </div>
    );

  // ── the contract, in the order the law asks for it ──
  const covers = plan !== undefined ? coverOf(plan, house, t, locale) : packCover(pack!, t);
  const where = whereOf(offer.locations, house, t, locale);
  const cancelLink = <Go key="c" href={hrefOf("cancel")} onGo={() => go("cancel")}>{t("legal.cancel")}</Go>;
  const facts: Fact[] = (() => {
    if (pack !== undefined)
      return [
        [t("fact.pack"), `${pack.name} · ${t("price.classes", { n: pack.classes })}`],
        [t("fact.price"), rich("fact.once", { amount: <b key="a" className="m">{f.money(x.price)}</b> })],
        [t("fact.valid"), t("price.fromFirst", { life: lifeOf(pack.validDays, f) })],
        [t("fact.where"), `${covers} · ${where}`],
        ...(x.asksEarly ? [[t("fact.withdraw"), t("fact.withdrawPack")] as Fact] : []),
      ];
    const p = plan!;
    const term = p.minimum === null ? null : f.count(p.minimum * p.every, p.period);
    const total = p.minimumTotal === null ? [] : [[t("fact.total"), <b key="t" className="m">{f.money(p.minimumTotal)}</b>] as Fact];
    if (studio.profile === "uk" || studio.profile === "us")
      return [
        [t("fact.continues"), t("fact.continuesSub")],
        [t("fact.minimum"), term === null || dates.minimumEnds === null ? t("fact.none") : rich("fact.termTo", { term, day: f.dayYear(dates.minimumEnds) })],
        [t("fact.first"), p.joiningFee === null ? rich("fact.firstOn", { amount: <b key="a" className="m">{f.money(dates.firstCharge.amount)}</b>, day: f.dayYear(dates.firstCharge.on) }) : rich("fact.firstWithFee", { amount: <b key="a" className="m">{f.money(dates.firstCharge.amount)}</b>, day: f.dayYear(dates.firstCharge.on), price: f.money(x.price), fee: f.money(p.joiningFee) })],
        [t("fact.often"), p.period === "month" ? rich("fact.oftenOn", { amount: f.money(x.price), rhythm: <span key="r">{rhythm(p, t, f)}</span>, day: ordinal(locale, Number(dates.startsOn.slice(8))) }) : <><b className="m">{f.money(x.price)}</b> {rhythm(p, t, f)}</>],
        ...(p.minimumTotal === null ? [] : [[t("fact.minimumTotal"), rich("fact.minimumTotalSub", { amount: <b key="t" className="m">{f.money(p.minimumTotal)}</b> })] as Fact]),
        [t("fact.end"), rich(studio.email === null ? "fact.endSub" : "fact.endMail", { link: cancelLink, ...(studio.email === null ? {} : { email: studio.email }) })],
        ...(studio.profile === "uk" && dates.remindBy !== null ? [[t("fact.remind"), rich("fact.remindSub", { day: f.dayYear(dates.remindBy) })] as Fact] : []),
        ...(x.asksEarly ? [[t("fact.cooling"), rich(starts ? "fact.coolingUsed" : "fact.coolingSub", { day: f.dayYear(dates.coolingOffUntil) })] as Fact] : []),
      ];
    return [
      [t("fact.plan"), `${p.name} · ${covers} · ${where}`],
      [t("fact.price"), <><span className="m">{f.money(x.price)}</span> {rhythm(p, t, f)}</>],
      ...(p.joiningFee === null ? [] : [[t("fact.joiningFee"), rich("fact.once", { amount: f.money(p.joiningFee) })] as Fact]),
      [t("fact.minimum"), term === null || dates.minimumEnds === null ? t("fact.none") : rich("fact.termTo", { term, day: f.dayYear(dates.minimumEnds) })],
      ...total,
      [t("fact.notice"), p.period === "month" && p.every === 1 ? t(p.minimum === null ? "price.monthly" : "price.thenMonthly") : t("price.renews")],
      [t("fact.end"), rich("fact.endSub", { link: cancelLink })],
      ...(x.asksEarly ? [[t("fact.withdraw"), t("fact.withdrawPlan", { button: t("withdraw.title") })] as Fact] : []),
    ];
  })();

  const rules = x.rules === null ? null : (
    <Card>
      <h2 className="h3">{t("rules.before")}</h2>
      <div className="card pad-s col" style={{ gap: 8, background: "var(--surface-2)", boxShadow: "none" }}>
        <div className="row wrap">
          <b className="grow">{t("rules.titleVersion", { n: x.rules.version, day: f.date(x.rules.publishedAt) })}</b>
          <button type="button" className="link" aria-expanded={read} onClick={() => setRead(!read)}>{t(read ? "rules.hide" : "rules.readThem")}</button>
        </div>
        {read ? <><RulesList body={x.rules.body} /><RulesWords version={x.rules.version} /></> : <p className="tiny">{t("rules.read", { n: x.rules.version })}</p>}
        {child !== null ? <p className="tiny">{t("rules.forChild", { name: firstOf(child.name) })}</p> : null}
        <TextField label={t("rules.sign")} autoComplete="name" error={unsigned ? t("rules.signFull") : undefined} value={name} onChange={(e) => { setName(e.target.value); setUnsigned(false); }} />
      </div>
    </Card>
  );
  const askHealth = x.health && port.has("health") ? (
    <Card>
      <div className="row">
        <b className="grow">{t("health.title")}</b>
        <Chip>{t("health.optional")}</Chip>
      </div>
      <Check checked={health} onChange={setHealth} label={child === null ? t("health.consent", { studio: studio.name }) : t("health.consentChild", { studio: studio.name, name: child.name })} />
      <div className="col" style={{ gap: 4, fontSize: 12.5, color: "var(--fg-muted)" }}>
        <p>{t("health.free")}</p>
        <p>{t("health.who")}</p>
        <p>{t("health.until")}</p>
      </div>
      <p className="tiny"><b>{t("health.noNeed")}</b></p>
    </Card>
  ) : null;
  // PayPal takes a joining fee when somebody signs up, also when the membership starts later.
  const feeNow = plan !== undefined && plan.joiningFee !== null && !starts && (pay?.service === "paypal" || pay?.service === null) ? <Note icon="info" live>{t(pay.service === null ? "join.feeIfPaypal" : "join.feePaypal", { fee: f.money(plan.joiningFee) })}</Note> : null;
  const ways = x.services.every((s) => s.service === null) ? (x.services.length === 0 ? null : (
    <Card>
      <span className="eyebrow">{t("join.payWith")}</span>
      <p className="sub">{t(plan === undefined ? "service.pageOnce" : "service.pageSub")}</p>
      {feeNow}
    </Card>
  )) : (
    <Card>
      <fieldset className="col" style={{ gap: 8 }}>
        <legend className="eyebrow" style={{ marginBottom: 8 }}>{t("join.payWith")}</legend>
        {x.services.flatMap((s) => (s.service === null ? [] : [{ ...s, service: s.service }])).map((s) => (
          <div key={s.service} className="card pad-s" style={{ boxShadow: "none", ...(s.service === pay?.service ? { borderColor: "var(--accent)" } : {}) }}>
            <Radio
              name="service"
              checked={s.service === pay?.service}
              onChange={() => setService(s.service)}
              label={t(`service.${s.service}.name`)}
              sub={`${plan === undefined ? t(`service.${s.service}.once`) : t(`service.${s.service}.sub`, s.noticeDays === null ? {} : { days: f.count(s.noticeDays, "day") })}${plan?.pause != null && !s.pause ? ` ${t("service.noPause", { service: t(`service.${s.service}.name`) })}` : ""}`}
            />
          </div>
        ))}
      </fieldset>
      {feeNow}
    </Card>
  );
  const start = !x.asksEarly ? null : (
    <div className="card pad-s col" style={{ gap: 8, borderColor: "var(--border-strong)", boxShadow: "none" }} data-early="">
      <span className="eyebrow">{t(plan !== undefined ? "early.title" : "early.titlePack")}</span>
      <Check checked={early} onChange={setEarly} label={t(plan !== undefined ? "early.ask" : "early.askPack")} />
      <Note tone={early ? "t-warn" : "t-info"} icon={early ? "calendar-check" : "calendar-clock"} live>
        {plan !== undefined ? (early ? t("early.yes") : rich("early.no", { day: f.day(x.later.startsOn) })) : early ? t("early.yesPack") : rich("early.noPack", { day: f.day(x.later.startsOn) })}
      </Note>
    </div>
  );
  const chooser = me.children.length > 0 && x.prepared === null ? (
    <Card>
      <fieldset className="col" style={{ gap: 8 }}>
        <legend className="eyebrow" style={{ marginBottom: 8 }}>{t("join.forWhom")}</legend>
        {childrenOnly ? null : <Radio name="who" checked={who === null} onChange={() => setPicked(null)} label={t("join.forMe")} />}
        {me.children.map((c) => (
          <Radio key={c.id} name="who" checked={who === c.id} onChange={() => setPicked(c.id)} label={c.name} sub={t("join.youPay", { name: firstOf(c.name) })} />
        ))}
      </fieldset>
    </Card>
  ) : null;

  return (
    <div className="split" style={{ "--split": "minmax(0, 1fr) 460px", gap: 28 } as React.CSSProperties}>
      <div className="col">
        {x.prepared !== null ? (
          <Note tone="t-acc" icon="building-2">
            <b>{t("join.prepared", { studio: studio.name })}</b> {offer.name}, <span className="m">{f.money(x.price)}</span>.
            <div className="tiny">{rich("join.preparedAt", { when: f.when(x.prepared.at) })}</div>
          </Note>
        ) : null}
        <Card>
          <div className="row">
            <span className="grow">
              <span className="eyebrow">{title}</span>
              <h1 className="h1">{offer.name}</h1>
            </span>
            <b className="m big">{f.money(x.price)}</b>
          </div>
          <p className="sub">{covers} · {where}</p>
          {child !== null ? (
            <div className="row">
              <Avatar name={child.name} size={30} />
              <span className="grow">
                <b>{t("join.for", { name: child.name })}</b>{child.age !== null ? <> · <span className="m">{child.age}</span></> : null}
                <span className="tiny" style={{ display: "block" }}>{t("join.youPay", { name: firstOf(child.name) })}</span>
              </span>
            </div>
          ) : null}
        </Card>
        {chooser}
        {rules}
        {askHealth}
        {ways}
      </div>
      <aside className="col" style={{ gap: 14 }}>
        {start}
        <KeyFacts title={t(studio.profile === "uk" && plan !== undefined ? "fact.titleUk" : "fact.title")} facts={facts} />
        {problem !== null ? <Note tone="t-warn" icon="circle-alert" alert>{problem}</Note> : null}
        <Btn kind="primary" wide icon="lock" busy={busy} disabled={pay === undefined} style={{ minHeight: 48, fontSize: 15 }} onClick={press}>{t(plan !== undefined ? "join.do" : "join.doBuy")}</Btn>
        {pay !== undefined ? <p className="tiny" style={{ textAlign: "center" }}>{pay.service === null ? t("join.nextPage") : t("join.next", { service: serviceName })}</p> : <p className="tiny" style={{ textAlign: "center" }}>{t(x.newOnly ? "price.introFor" : "join.noService")}</p>}
        <p className="tiny row" style={{ gap: 6 }}><Icon name="file-text" size={14} /><span>{rich("join.terms", { terms: <Go key="t" href={hrefOf("legal", "terms")} onGo={() => go("legal", "terms")}>{t("legal.terms")}</Go>, withdrawal: <Go key="w" href={hrefOf("legal", "withdrawal")} onGo={() => go("legal", "withdrawal")}>{t("legal.withdrawal")}</Go> })}</span></p>
        <SoldBy studio={studio} />
      </aside>
    </div>
  );
}
