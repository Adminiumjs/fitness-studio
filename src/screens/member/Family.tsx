/**
 * A guardian's children: who books and pays for them, a sign-in of their own once they are old enough, and a second
 * guardian, whom the desk confirms. Until that is live on an install, the page shows the children and says whom to ask.
 */
import { useState, type FormEvent, type ReactNode } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { BornQuestion } from "../../components/BornQuestion.tsx";
import { HealthCard } from "../../components/HealthCard.tsx";
import { LinkAsks } from "../../components/LinkAsks.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Nothing } from "../../components/States.tsx";
import { Avatar, Btn, Card, Chip, Field, Icon, Mono, Note, TextField } from "../../components/ui.tsx";
import { firstOf, Refused, SignInError, TooMany, type Child, type MemberPort, type ToConfirm } from "../../data/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { refreshMine, say, signInThen, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { SignInFirst } from "./SignInFirst.tsx";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Why something of a family didn't go through. Adminium asks for a fresh sign-in before it changes who may act for a child. */
function Why({ error }: { error: unknown }) {
  const { t } = useI18n();
  if (error instanceof SignInError && error.problem === "step-up") return <>{t("account.stepUp")} <button type="button" className="link" onClick={() => signInThen("family")}>{t("nav.signIn")}</button></>;
  return t(error instanceof TooMany ? "family.tooMany" : error instanceof Refused ? "family.refused" : "common.notSaved");
}

/** Why it didn't work; a guardian's own date of birth, where that is what is missing, is asked right here. */
function Trouble({ port, error, onKept }: { port: MemberPort; error: unknown; onKept: () => void }) {
  if (error instanceof Refused && error.refusal.why === "born") return <BornQuestion port={port} forId={null} name={null} why="child" onKept={onKept} />;
  return <Note tone="t-warn" icon="circle-alert" alert><Why error={error} /></Note>;
}

/** One form that sends one thing: the check, the wait and the refusal are the same for all three here. */
function useSend(port: MemberPort, then: () => void) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReactNode>(null);
  const send = (check: () => string | null, work: () => Promise<void>) => (e: FormEvent) => {
    e.preventDefault();
    const wrong = check();
    setProblem(wrong);
    if (wrong !== null) return;
    setBusy(true);
    work().then(refreshMine).then(then, (error: unknown) => setProblem(<Trouble port={port} error={error} onKept={() => setProblem(null)} />)).finally(() => setBusy(false));
  };
  return { busy, send, alert: typeof problem === "string" ? <Note tone="t-warn" icon="circle-alert" alert>{problem}</Note> : problem };
}

function AddChild({ port, today, consentAge }: { port: MemberPort; today: string; consentAge: number }) {
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [born, setBorn] = useState("");
  const { busy, send, alert } = useSend(port, () => { say(t("family.added", { name: name.trim() })); setName(""); setBorn(""); });
  const check = () => (name.trim().split(/\s+/).length < 2 ? t("family.errName") : !/^\d{4}-\d{2}-\d{2}$/.test(born) || born > today ? t("family.errBorn") : null);
  return (
    <Card>
      <h2 className="h3">{t("join.childAdd")}</h2>
      <form className="col" noValidate onSubmit={send(check, () => port.addChild(name, born))}>
        <TextField label={t("family.name")} autoComplete="off" placeholder={t("family.nameHint")} value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label={t("family.born")} type="date" className="m" max={today} hint={t("family.bornHint", { n: consentAge })} value={born} onChange={(e) => setBorn(e.target.value)} />
        <Note>{t("family.rules")}</Note>
        {alert}
        <Btn kind="primary" type="submit" icon="user-plus" busy={busy}>{name.trim() === "" ? t("family.add") : t("family.addNamed", { name: firstOf(name) })}</Btn>
      </form>
    </Card>
  );
}

/** A child the studio added at the desk: theirs once they say so, with one press. */
function Confirm({ port, ask, contact }: { port: MemberPort; ask: ToConfirm; contact: string }) {
  const { t, rich } = useI18n();
  const name = firstOf(ask.name);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReactNode>(null);
  const yes = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await port.confirmChild(ask.linkId);
      await refreshMine();
      say(t("family.confirmed", { name }));
    } catch (error) {
      setProblem(<Trouble port={port} error={error} onKept={() => setProblem(null)} />);
      setBusy(false);
    }
  };
  return (
    <Card>
      <h2 className="h3">{rich("family.confirmTitle", { name: <bdi key="n">{ask.name}</bdi> })}</h2>
      <p className="sub">{t("family.confirmSub", { name })}</p>
      {problem}
      <Btn kind="primary" icon="check" style={{ alignSelf: "flex-start" }} busy={busy} onClick={() => void yes()}>{t("family.confirm", { name })}</Btn>
      <p className="tiny">{rich("family.confirmNot", { contact: <bdi key="c">{contact}</bdi> })}</p>
    </Card>
  );
}

function OtherGuardian({ port, kids }: { port: MemberPort; kids: Child[] }) {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [child, setChild] = useState(kids[0]!.id);
  const [sent, setSent] = useState(false);
  const { busy, send, alert } = useSend(port, () => setSent(true));
  return (
    <Card>
      <h2 className="h3">{t("family.other")}</h2>
      {sent ? <Note icon="shield-check" live><b>{t("family.sent")}</b> {t("family.otherSent")}</Note> : (
        <form className="col" noValidate onSubmit={send(() => (EMAIL.test(email.trim()) ? null : t("signin.errEmail")), () => port.inviteGuardian(child, email))}>
          <p className="sub">{t("family.otherSub")}</p>
          {kids.length > 1 ? <Field label={t("family.otherFor")}>{(p) => <select className="in" {...p} value={child} onChange={(e) => setChild(e.target.value)}>{kids.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}</Field> : null}
          <TextField label={t("family.otherEmail")} type="email" autoComplete="off" dir="ltr" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          {alert}
          <Btn type="submit" icon="send" busy={busy}>{t("family.send")}</Btn>
        </form>
      )}
    </Card>
  );
}

function OwnLogin({ port, child, onClose }: { port: MemberPort; child: Child; onClose: () => void }) {
  const { t, rich } = useI18n();
  const name = firstOf(child.name);
  const [email, setEmail] = useState("");
  const { busy, send, alert } = useSend(port, () => { say(t("family.sent")); onClose(); });
  return (
    <Sheet title={t("family.giveLogin", { name })} onClose={onClose}>
      <form className="col" noValidate onSubmit={send(() => (EMAIL.test(email.trim()) ? null : t("signin.errEmail")), () => port.inviteTeen(child.id, email))}>
        <p className="sub">{rich("family.loginSub", { name: <span key="n">{name}</span>, age: child.age ?? 0 })}</p>
        <TextField label={t("family.theirEmail", { name })} type="email" autoComplete="off" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Note tone="t-acc"><b>{t("family.canBook", { name })}</b> {t("family.staysYours")}</Note>
        {alert}
        <Btn kind="primary" type="submit" wide icon="send" busy={busy}>{t("family.send")}</Btn>
      </form>
    </Sheet>
  );
}

/** A sign-in given and not used yet: every guardian was written to about it, and any of them may take it back. */
function LoginAsked({ port, child, name, to, until }: { port: MemberPort; child: string; name: string; to: string; until: string }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ReactNode>(null);
  const back = () => {
    setBusy(true);
    setProblem(null);
    port.takeBackLogin(child).then(refreshMine).then(() => say(t("family.takenBack", { name })), (error: unknown) => setProblem(<Why error={error} />)).finally(() => setBusy(false));
  };
  return (
    <>
      <p className="tiny row" style={{ gap: 6 }}><Icon name="mail-check" size={16} style={{ color: "var(--pos)" }} /><span>{rich("family.invited", { to: <span key="t" dir="ltr">{to}</span>, when: f.when(until) })}</span></p>
      {/* Said beside every one, whatever the address: this page never tells anybody that it is known here. */}
      <p className="tiny">{t("family.noMail")}</p>
      {problem !== null ? <Note tone="t-warn" icon="circle-alert" alert>{problem}</Note> : null}
      <Btn small kind="danger" busy={busy} style={{ alignSelf: "flex-start" }} onClick={back}>{t("family.takeBack")}</Btn>
    </>
  );
}

export default function Family({ port, studio }: MemberScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const me = useApp((s) => s.me);
  const [giving, setGiving] = useState<Child | null>(null);
  const health = useAsync(async () => (me === null || !port.has("health") ? [] : Promise.all(me.children.map(async (c) => ({ child: c, view: await port.health(c.id) })))), [port, me?.id, me?.children.length]);
  if (me === null) return <SignInFirst title={t("account.family")} view="family" />;
  if (me.paidBy !== null) return <Nothing icon="gift" title={t("price.teen", { name: me.paidBy })}>{t("mine.teen", { name: me.paidBy })}</Nothing>;
  const live = port.has("family");
  const childCard = (c: Child) => {
    const name = firstOf(c.name);
    const own = c.login.state === "own";
    return (
      <li key={c.id} className="card pad-s col" style={{ gap: 8 }}>
        <div className="row">
          <Avatar name={c.name} size={36} />
          <span className="grow">
            <b>{name}</b>{c.age !== null ? <> · <Mono>{String(c.age)}</Mono></> : null}
            <span className="tiny" style={{ display: "block" }}>{c.login.state === "own" ? rich("family.ownSince", { day: f.day(c.login.since) }) : t("family.noLogin", { name })}</span>
          </span>
          <Chip tone={own ? "t-acc" : "t-n"}>{t(own ? "family.own" : "family.byYou")}</Chip>
        </div>
        {own ? <p className="tiny">{t("family.canBook", { name })}</p> : null}
        {c.login.state === "invited" ? <LoginAsked port={port} child={c.id} name={name} to={c.login.to} until={c.login.until} /> : null}
        {c.rulesSignedAt !== null ? <p className="tiny">{rich("family.signed", { name: <span key="n">{name}</span>, day: f.day(c.rulesSignedAt) })}</p> : null}
        {live && c.login.state === "none" && c.age !== null && c.age >= studio.consentAge ? <Btn small icon="send" onClick={() => setGiving(c)}>{t("family.giveLogin", { name })}</Btn> : null}
      </li>
    );
  };
  return (
    <>
      <h1 className="h1">{t("nav.account")} · {t("account.family")}</h1>
      {live ? null : <Note>{rich("state.waiting", { contact: studio.email ?? studio.name })}</Note>}
      <LinkAsks port={port} asks={me.asks} />
      {me.toConfirm.map((ask) => <Confirm key={ask.linkId} port={port} ask={ask} contact={studio.email ?? studio.name} />)}
      <div className="split" style={{ "--split": "minmax(0, 1.2fr) minmax(0, 1fr)" } as React.CSSProperties}>
        <Card>
          <h2 className="h2">{t("account.family")}</h2>
          <p className="sub">{t("family.sub", { n: studio.consentAge })}</p>
          {me.children.length === 0 ? <Nothing icon="baby" title={t("family.none")} /> : <ul className="col">{me.children.map(childCard)}</ul>}
        </Card>
        {live ? (
          <div className="col">
            {health.status === "ready" ? health.value.map(({ child, view }) => (view === null ? null : <HealthCard key={child.id} port={port} view={view} forId={child.id} name={firstOf(child.name)} onChange={health.reload} />)) : null}
            <AddChild port={port} today={f.dayOf(new Date(port.now()).toISOString())} consentAge={studio.consentAge} />
            {me.children.length > 0 ? <OtherGuardian port={port} kids={me.children} /> : null}
          </div>
        ) : null}
      </div>
      {giving !== null ? <OwnLogin port={port} child={giving} onClose={() => setGiving(null)} /> : null}
    </>
  );
}
