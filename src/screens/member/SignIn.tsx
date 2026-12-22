/**
 * Signing in: an address, then the code or the link Adminium sends to it. The first time is the same step: it makes the
 * account, after one question about age. Whoever is too young for a sign-in of their own is told who can add them, and
 * nothing of theirs is kept.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { Loading } from "../../components/States.tsx";
import { Btn, Check, Icon, Note, Radio, TextField } from "../../components/ui.tsx";
import { SignInError, type SignInProblem } from "../../data/port.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { app, go, refresh, useApp } from "../../state/app.ts";
import { PrivacyLine } from "./Legal.tsx";

type Step = "opening" | "email" | "sent" | "code" | "age" | "young";
const SAYS: Record<SignInProblem, MessageKey> = { "too-soon": "signin.tooSoon", "no-mail": "signin.noMail", locked: "signin.locked", expired: "signin.expired", offline: "state.offlineSub", elsewhere: "signin.expired", "step-up": "account.stepUp", other: "common.notSaved" };
const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
/** "t…@example.com": enough to spot a typing mistake, not enough to read over a shoulder. */
export const masked = (email: string) => email.trim().replace(/^(.)[^@]*/, "$1…");
/** How long a code and its link work, in minutes: Adminium's own. */
const MINUTES = 20;

export default function SignIn({ port, studio }: MemberScreenProps) {
  const { t, rich, locale } = useI18n();
  const { link, after } = useApp((s) => s);
  const [step, setStep] = useState<Step>(link !== null ? "opening" : "email");
  // Asked for a fresh code while signed in, nobody types their address again.
  const [email, setEmail] = useState(() => app.get().me?.email ?? "");
  const [code, setCode] = useState("");
  const [keep, setKeep] = useState(false);
  const [old, setOld] = useState<boolean | null>(null);
  const [problem, setProblem] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const taken = useRef(false);

  const failed = (error: unknown) => {
    if (error instanceof SignInError && error.problem === "elsewhere" && error.home !== null) {
      window.location.assign(error.home);
      return;
    }
    setProblem(t(SAYS[error instanceof SignInError ? error.problem : "other"]));
  };
  const done = async () => {
    await refresh();
    app.set({ after: null });
    go(after?.view ?? "timetable", after?.rest ?? null);
    if (after?.sheet !== undefined) app.set({ sheet: after.sheet });
  };
  const signedIn = async () => {
    if (await port.ageAsked()) setStep("age");
    else await done();
  };
  useEffect(() => {
    if (link === null || taken.current) return;
    taken.current = true;
    app.set({ link: null });
    port.openLink(link).then(async (ok) => {
      if (ok) return signedIn();
      setStep("email");
      setProblem(t("signin.expired"));
    }).catch((error: unknown) => {
      setStep("email");
      failed(error);
    });
    // Once, for the link the page was opened with.
  }, [link]);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      failed(error);
    } finally {
      setBusy(false);
    }
  };
  const send = () => run(async () => {
    await port.sendCode(email, locale);
    setCode("");
    setStep("sent");
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (step === "email") {
      if (!looksLikeEmail(email)) setProblem(t("signin.errEmail"));
      else void send();
    } else if (step === "code") {
      if (!/^\d{6}$/.test(code.replace(/\s/g, ""))) setProblem(t("signin.errCode"));
      else
        void run(async () => {
          const r = await port.checkCode(email, code, keep);
          if (r.ok) await signedIn();
          else setProblem(r.triesLeft > 0 ? t("signin.wrong", { n: r.triesLeft }) : t("signin.locked"));
        });
    } else if (step === "age") {
      if (old === null) setProblem(t("signin.errAge"));
      else
        void run(async () => {
          await port.confirmAge(old);
          if (old) await done();
          else {
            await refresh();
            setStep("young");
          }
        });
    }
  };
  const alert = problem !== null ? <Note tone="t-danger" icon="circle-alert" alert id="signin-problem">{problem}</Note> : null;
  if (step === "opening") return <Loading />;
  return (
    <form className="card pad col card-narrow" style={{ gap: 14 }} noValidate onSubmit={submit}>
      {step === "email" ? (
        <>
          <h1 className="h1">{t("nav.signIn")}</h1>
          <p className="sub">{t("signin.sub")}</p>
          <TextField label={t("signin.email")} type="email" autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} />
          {alert}
          <Btn kind="primary" type="submit" busy={busy}>{t("signin.send")}</Btn>
          <PrivacyLine>{t("signin.privacy")}</PrivacyLine>
        </>
      ) : step === "sent" ? (
        <>
          <div className="col" style={{ gap: 10 }} role="status">
            <Icon name="mail-check" size={34} style={{ color: "var(--accent)" }} />
            <h1 className="h1">{t("signin.sentTitle")}</h1>
            <p className="sub">{rich("signin.sentSub", { email: <span key="e">{masked(email)}</span>, n: MINUTES })}</p>
          </div>
          {alert}
          <Btn kind="primary" onClick={() => { setStep("code"); setProblem(null); }}>{t("signin.type")}</Btn>
          <Btn kind="quiet" busy={busy} onClick={() => void send()}>{t("signin.again")}</Btn>
          <Btn kind="quiet" onClick={() => { setStep("email"); setProblem(null); }}>{t("signin.other")}</Btn>
        </>
      ) : step === "code" ? (
        <>
          <h1 className="h1">{t("signin.type")}</h1>
          <p className="sub">{rich("signin.codeSub", { email: <span key="e">{masked(email)}</span> })}</p>
          <TextField label={t("signin.code")} className="m" style={{ letterSpacing: ".2em", fontSize: 20 }} inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={7} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))} />
          <Check checked={keep} onChange={setKeep} label={t("signin.keep")} sub={t("signin.keepSub")} />
          {alert}
          <Btn kind="primary" type="submit" busy={busy}>{t("nav.signIn")}</Btn>
          <Btn kind="quiet" onClick={() => void send()}>{t("signin.again")}</Btn>
        </>
      ) : step === "age" ? (
        <>
          <h1 className="h1">{t("signin.ageTitle")}</h1>
          <p className="sub">{rich("signin.ageSub", { studio: <span key="s">{studio.name}</span>, n: studio.consentAge })}</p>
          <fieldset className="col">
            <legend className="lbl" style={{ marginBottom: 8 }}>{t("signin.ageHow")}</legend>
            <Radio name="age" checked={old === true} onChange={() => setOld(true)} label={t("signin.ageYes", { n: studio.consentAge })} />
            <Radio name="age" checked={old === false} onChange={() => setOld(false)} label={t("signin.ageNo", { n: studio.consentAge })} />
          </fieldset>
          {alert}
          <Btn kind="primary" type="submit" busy={busy}>{t("rules.continue")}</Btn>
        </>
      ) : (
        <>
          <h1 className="h1">{t("signin.youngTitle")}</h1>
          <p className="sub">{t("signin.youngSub")}</p>
          <Btn onClick={() => go("timetable")}>{t("book.back")}</Btn>
        </>
      )}
    </form>
  );
}
