/** One's own details, the house rules one signed, contracts, the optional health answers, one's data, and signing out. */
import { useState, type FormEvent, type ReactNode } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { hrefOf } from "../../app/address.ts";
import { RulesList, RulesWords } from "../../components/HouseRules.tsx";
import { chooseLanguage } from "../../components/Shell.tsx";
import { Sheet } from "../../components/Sheet.tsx";
import { Btn, Card, Check, Field, Icon, LineLink, Note, Radio, TextField } from "../../components/ui.tsx";
import { SignInError, type AccountView, type Me, type MemberPort } from "../../data/port.ts";
import { LANGUAGES, matchLanguage, NATIVE } from "../../i18n/locale.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { app, go, refreshMine, say, signInThen, signOut, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { save } from "./Membership.tsx";
import { SignInFirst } from "./SignInFirst.tsx";

function Details({ port, me, places }: { port: MemberPort; me: Me; places: { id: string; name: string }[] }) {
  const { t } = useI18n();
  const [name, setName] = useState(me.name);
  const [home, setHome] = useState(me.homeLocationId ?? places[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [empty, setEmpty] = useState(false);
  const changed = name.trim() !== me.name || (places.length > 1 && home !== (me.homeLocationId ?? places[0]?.id));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() === "") return setEmpty(true);
    setBusy(true);
    port.saveDetails({ name, phone: me.phone, homeLocationId: home === "" ? null : home }).then(refreshMine).then(() => say(t("account.saved")), () => say(t("common.notSaved"))).finally(() => setBusy(false));
  };
  return (
    <Card>
      <h2 className="h3">{t("account.details")}</h2>
      <form className="col" noValidate onSubmit={submit}>
        <TextField label={t("account.name")} autoComplete="name" value={name} error={empty ? t("account.nameEmpty") : undefined} onChange={(e) => { setName(e.target.value); setEmpty(false); }} />
        <TextField label={t("signin.email")} type="email" dir="ltr" readOnly value={me.email ?? ""} hint={t("account.emailHint")} />
        {places.length > 1 ? (
          <Field label={t("account.home")} hint={t("account.homeHint")}>
            {(p) => <select className="in" {...p} value={home} onChange={(e) => setHome(e.target.value)}>{places.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>}
          </Field>
        ) : null}
        {changed ? <Btn kind="primary" type="submit" busy={busy}>{t("common.save")}</Btn> : null}
      </form>
    </Card>
  );
}

/** Reminders by e-mail, and texts to one's own number: neither is needed to book. */
function Messages({ port, me }: { port: MemberPort; me: Me }) {
  const { t } = useI18n();
  const [reminders, setReminders] = useState(me.reminders);
  const [texts, setTexts] = useState(me.texts);
  const [phone, setPhone] = useState(me.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [empty, setEmpty] = useState(false);
  const number = phone.trim() === "" ? null : phone.trim();
  const changed = reminders !== me.reminders || texts !== me.texts || number !== me.phone;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (texts && !/^\+?[\d\s()/-]{6,}$/.test(number ?? "")) return setEmpty(true);
    setBusy(true);
    port.saveMessages({ reminders, texts, phone: number }).then(refreshMine).then(() => say(t("account.saved")), () => say(t("common.notSaved"))).finally(() => setBusy(false));
  };
  return (
    <Card>
      <h2 className="h3">{t("account.messages")}</h2>
      <form className="col" noValidate onSubmit={submit}>
        <Check checked={reminders} onChange={setReminders} label={t("account.reminders")} />
        <Check checked={texts} onChange={(on) => { setTexts(on); setEmpty(false); }} label={t("account.texts")} />
        <TextField label={t("account.phone")} type="tel" autoComplete="tel" dir="ltr" value={phone} hint={t("account.phoneHint")} error={empty ? t("account.phoneFirst") : undefined} onChange={(e) => { setPhone(e.target.value); setEmpty(false); }} />
        {changed ? <Btn kind="primary" type="submit" busy={busy}>{t("common.save")}</Btn> : null}
      </form>
    </Card>
  );
}

/** Asked for by nobody, needed for nothing: what somebody chose to say, who reads it, and one press to take it back. */
function Health({ port, view, onChange }: { port: MemberPort; view: NonNullable<AccountView["health"]>; onChange: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const studio = useApp((s) => s.studio);
  const given = view.given;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(given?.answer ?? "");
  const [agreed, setAgreed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = (work: Promise<void>, done: string) => {
    setBusy(true);
    work.then(() => { setOpen(false); setAgreed(false); onChange(); say(done); }, () => say(t("common.notSaved"))).finally(() => setBusy(false));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim() === "") return setProblem(t("health.empty"));
    if (!agreed) return setProblem(t("health.agreeFirst"));
    setProblem(null);
    run(port.saveHealth(text.trim()), t("health.saved"));
  };
  return (
    <Card>
      <h2 className="h3">{t("health.title")}</h2>
      <p className="sub">{t("health.who")}</p>
      {open ? (
        <form className="col" noValidate onSubmit={submit}>
          <Field label={t("health.ask")}>{(p) => <textarea className="in" rows={3} dir="auto" maxLength={1000} autoComplete="off" {...p} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
          <Check checked={agreed} onChange={setAgreed} label={t("health.consent", { studio: studio?.name ?? "" })} />
          <p className="tiny">{t("health.free")} {t("health.until")}</p>
          {problem !== null ? <Note tone="t-warn" icon="circle-alert" alert>{problem}</Note> : null}
          <div className="row wrap">
            <Btn small kind="primary" type="submit" busy={busy}>{t("common.save")}</Btn>
            <Btn small kind="quiet" onClick={() => { setOpen(false); setProblem(null); }}>{t("common.back")}</Btn>
          </div>
        </form>
      ) : given === null ? (
        <>
          <p className="tiny">{t("health.none")}</p>
          <Btn small icon="pencil" onClick={() => { setText(""); setOpen(true); }}>{t("health.add")}</Btn>
        </>
      ) : (
        <>
          <div className="card pad-s" style={{ background: "var(--surface-2)", boxShadow: "none" }}>
            <p dir="auto">{given.answer}</p>
            <p className="tiny" style={{ marginTop: 4 }}>{rich("health.confirmed", { n: given.version, day: f.day(given.confirmedOn) })}</p>
          </div>
          <div className="row wrap">
            <Btn small icon="pencil" onClick={() => { setText(given.answer); setOpen(true); }}>{t("health.update")}</Btn>
            <Btn small kind="danger" icon="trash-2" busy={busy} onClick={() => run(port.dropHealth(), t("health.dropped"))}>{t("health.drop")}</Btn>
          </div>
        </>
      )}
    </Card>
  );
}

export default function Account({ port, house }: MemberScreenProps) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const me = useApp((s) => s.me);
  const read = useAsync(async () => (me === null ? null : port.account()), [port, me?.id]);
  const ways = useAsync(async () => (me === null || me.paidBy !== null ? [] : port.withdrawable()), [port, me?.id]);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<ReactNode>(null);
  if (me === null) return <SignInFirst title={t("nav.account")} view="account" />;
  const view = read.status === "ready" ? read.value : null;
  const back = ways.status === "ready" ? ways.value[0] : undefined;
  const teen = me.paidBy !== null;
  const now = matchLanguage(locale) ?? "en-US";

  const failed = (error: unknown) =>
    setProblem(error instanceof SignInError && error.problem === "step-up" ? <>{t("account.stepUp")} <button type="button" className="link" onClick={() => signInThen("account")}>{t("nav.signIn")}</button></> : t("common.notSaved"));
  const run = async (id: string, work: () => Promise<void>) => {
    setBusy(id);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      failed(error);
    } finally {
      setBusy(null);
    }
  };
  const download = () => run("download", async () => {
    const file = await port.download();
    save(file.blob, file.filename);
  });
  const erase = () => run("erase", async () => {
    const { kept } = await port.erase();
    app.set({ me: null, mine: { bookings: [], waiting: [] }, forId: null });
    go("timetable");
    say(kept > 0 ? t("account.erasedKept", { n: kept }) : t("account.erased"));
  });
  const wrong = problem !== null ? <Note tone="t-warn" icon="circle-alert" alert>{problem}</Note> : null;
  return (
    <>
      <h1 className="h1">{t("nav.account")}</h1>
      <div className="split" style={{ "--split": "minmax(0, 1fr) minmax(0, 1fr)" } as React.CSSProperties}>
        <div className="col">
          <Details key={me.id} port={port} me={me} places={house.locations} />
          <Messages key={`messages-${me.id}`} port={port} me={me} />
          <Card>
            <fieldset>
              <legend className="h3" style={{ marginBottom: 10 }}>{t("account.language")}</legend>
              <div className="cards" style={{ "--cards": "repeat(auto-fill, minmax(130px, 1fr))", gap: 10 } as React.CSSProperties}>
                {LANGUAGES.map((l) => <Radio key={l} name="language" checked={l === now} onChange={() => chooseLanguage(l)} label={<span lang={l}>{NATIVE[l]}</span>} />)}
              </div>
            </fieldset>
            <p className="tiny">{t("account.languageSub")}</p>
          </Card>
          {view?.rules != null ? (
            <Card>
              <h2 className="h3">{t("account.rules")}</h2>
              <div className="row">
                <Icon name={view.rules.signedAt === null ? "file-text" : "file-check"} size={18} style={{ color: view.rules.signedAt === null ? "var(--fg-muted)" : "var(--pos)" }} />
                <span className="grow">{rich("account.rulesVersion", { n: view.rules.version, day: f.day(view.rules.from) })} · {view.rules.signedAt === null ? t("account.rulesUnsigned") : rich("account.rulesSigned", { when: f.when(view.rules.signedAt) })}</span>
                <button type="button" className="link" aria-expanded={rulesOpen} onClick={() => setRulesOpen(!rulesOpen)}>{t(rulesOpen ? "rules.hide" : "rules.readThem")}</button>
              </div>
              {rulesOpen ? <><RulesList body={view.rules.body} /><RulesWords version={view.rules.version} /></> : null}
            </Card>
          ) : null}
          {teen ? null : (
            <Card>
              <h2 className="h3">{t("account.family")}</h2>
              <LineLink href={hrefOf("family")} onGo={() => go("family")} sub={me.children.length === 0 ? t("account.familyNone") : new Intl.ListFormat(locale, { type: "conjunction" }).format(me.children.map((c) => c.name))}>{t(me.children.length === 0 ? "join.childAdd" : "account.familyOpen")}</LineLink>
            </Card>
          )}
          {teen ? null : (
            <Card>
              <h2 className="h3">{t("account.money")}</h2>
              <div>
                <LineLink href={hrefOf("membership")} onGo={() => go("membership")}>{t("account.membership")}</LineLink>
                <LineLink href={hrefOf("cancel")} onGo={() => go("cancel")} sub={t("account.cancelSub")}>{t("legal.cancel")}</LineLink>
                {back !== undefined ? <LineLink href={hrefOf("withdraw")} onGo={() => go("withdraw")} sub={rich("money.withdrawSub", { day: f.day(back.until) })}>{t("withdraw.title")}</LineLink> : null}
              </div>
            </Card>
          )}
        </div>
        <div className="col">
          {view?.health != null ? <Health port={port} view={view.health} onChange={read.reload} /> : null}
          <Card>
            <h2 className="h3">{t("account.data")}</h2>
            <div className="row wrap">
              <Btn small icon="download" busy={busy === "download"} onClick={() => void download()}>{t("account.download")}</Btn>
              <Btn small kind="danger" icon="eraser" onClick={() => { setProblem(null); setErasing(true); }}>{t("account.erase")}</Btn>
            </div>
            {erasing ? null : wrong}
            <p className="tiny">{t("account.dataSub")}</p>
          </Card>
          <Card>
            <h2 className="h3">{t("account.signedIn")}</h2>
            <div className="row">
              <Icon name="smartphone" size={18} />
              <span className="grow">
                <b>{t("account.device")}</b>
                {view !== null ? <span className="tiny" style={{ display: "block" }}>{t(view.keptSignedIn ? "account.kept" : "account.notKept")}</span> : null}
              </span>
              <Btn small onClick={() => void signOut(false)}>{t("shell.signOut")}</Btn>
            </div>
            <Btn small kind="danger" icon="log-out" onClick={() => void signOut(true)}>{t("shell.signOutEverywhere")}</Btn>
          </Card>
        </div>
      </div>
      {erasing ? (
        <Sheet title={t("account.eraseTitle")} onClose={() => setErasing(false)} foot={<><Btn kind="danger" wide icon="eraser" busy={busy === "erase"} onClick={() => void erase()}>{t("account.eraseDo")}</Btn><Btn kind="quiet" wide onClick={() => setErasing(false)}>{t("account.eraseKeep")}</Btn></>}>
          <p>{t("account.eraseText")}</p>
          <Note tone="t-warn" icon="triangle-alert">{t("account.eraseContract")}</Note>
          {wrong}
        </Sheet>
      ) : null}
    </>
  );
}
