/**
 * The studio's health questions: asked for by nobody, needed for nothing. What somebody chose to say, who reads it, one
 * press to say it is still right and one to take it back. The consent has its own box, unticked, in the studio's words.
 */
import { useState, type FormEvent } from "react";

import { linesOf, shownNow } from "../data/health.ts";
import { Changed, type HealthQuestion, type HealthValues, type HealthView, type MemberPort } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { useFormat } from "../i18n/useFormat.tsx";
import { say } from "../state/app.ts";
import { Btn, Card, Check, Field, Note, Radio, TextField } from "./ui.tsx";

function Question({ q, value, onChange }: { q: HealthQuestion; value: unknown; onChange: (v: unknown) => void }) {
  const text = typeof value === "string" || typeof value === "number" ? String(value) : "";
  if (q.kind === "long") return <Field label={q.label} hint={q.help ?? undefined}>{(p) => <textarea className="in" rows={3} dir="auto" maxLength={1000} autoComplete="off" {...p} value={text} onChange={(e) => onChange(e.target.value)} />}</Field>;
  if (q.kind === "one" || q.kind === "several") {
    const picked = q.kind === "several" ? (Array.isArray(value) ? (value as string[]) : []) : [text];
    return (
      <fieldset className="col" style={{ gap: 6 }}>
        <legend className="lbl" style={{ marginBottom: 6 }}><bdi>{q.label}</bdi></legend>
        {q.help !== null ? <p className="tiny" dir="auto">{q.help}</p> : null}
        {q.choices.map((c) => q.kind === "one"
          ? <Radio key={c.id} name={`health-${q.id}`} checked={text === c.id} onChange={() => onChange(c.id)} label={<bdi>{c.label}</bdi>} />
          : <Check key={c.id} checked={picked.includes(c.id)} onChange={(on) => onChange(on ? [...picked, c.id] : picked.filter((x) => x !== c.id))} label={<bdi>{c.label}</bdi>} />)}
      </fieldset>
    );
  }
  return <TextField label={q.label} hint={q.help ?? undefined} type={q.kind === "date" ? "date" : "text"} inputMode={q.kind === "number" ? "decimal" : undefined} autoComplete="off" maxLength={200} value={text} onChange={(e) => onChange(e.target.value)} />;
}

export function HealthCard({ port, view, forId, name, onChange }: { port: MemberPort; view: HealthView; forId: string | null; /** A child's first name. */ name: string | null; onChange: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const { form, given } = view;
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<HealthValues>(given?.values ?? {});
  const [agreed, setAgreed] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (form === null && given === null) return null;
  const run = (work: () => Promise<string>) => {
    setBusy(true);
    setProblem(null);
    work().then((done) => { setOpen(false); setAgreed(false); onChange(); say(done); }, (error: unknown) => { setProblem(t(error instanceof Changed ? "health.changed" : "common.notSaved")); setAgreed(false); onChange(); }).finally(() => setBusy(false));
  };
  const asked = form === null ? [] : shownNow(form.questions, values);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const lines = linesOf(asked, values);
    if (lines.length === 0) return setProblem(t("health.empty"));
    if (asked.some((q) => q.required && !lines.some((l) => l.question === q.label))) return setProblem(t("health.missing"));
    if (!agreed) return setProblem(t("health.agreeFirst"));
    // Only what is still asked goes: an answer to a question that went away with another one stays here.
    const sent = Object.fromEntries(asked.flatMap((q) => { const v = values[q.id]; return v === undefined || v === "" ? [] : [[q.id, q.kind === "number" ? Number(String(v).replace(",", ".")) : typeof v === "string" ? v.trim() : v]]; }));
    run(async () => t((await port.saveHealth(sent, form!.version, form!.language, forId)) === "waiting" ? "health.savedWaits" : "health.saved"));
  };
  const alert = problem !== null ? <Note tone="t-warn" icon="circle-alert" alert>{problem}</Note> : null;
  const box = form === null ? null : <Check checked={agreed} onChange={setAgreed} label={<bdi>{form.consent}</bdi>} />;
  return (
    <Card>
      <h2 className="h3">{name === null ? t("health.title") : t("health.titleFor", { name })}</h2>
      <p className="sub">{t(name === null ? "health.who" : "health.whoChild")}</p>
      {view.stop !== null && given === null ? <Note>{t(view.stop === "guardian" ? "health.guardianGives" : "health.bornFirst")}</Note> : open && form !== null ? (
        <form className="col" noValidate onSubmit={submit}>
          {form.intro !== null ? <p className="tiny" dir="auto">{form.intro}</p> : null}
          {asked.map((q) => <Question key={q.id} q={q} value={values[q.id]} onChange={(v) => setValues((now) => ({ ...now, [q.id]: v }))} />)}
          {box}
          <p className="tiny">{t("health.free")} {t("health.until")}{view.both ? ` ${t("health.bothAgree")}` : ""}</p>
          {alert}
          <div className="row wrap">
            <Btn small kind="primary" type="submit" busy={busy}>{t("common.save")}</Btn>
            <Btn small kind="quiet" onClick={() => { setOpen(false); setProblem(null); }}>{t("common.back")}</Btn>
          </div>
        </form>
      ) : given === null ? (
        <>
          <p className="tiny">{t("health.none")}</p>
          <Btn small icon="pencil" onClick={() => { setValues({}); setOpen(true); }}>{t("health.add")}</Btn>
        </>
      ) : (
        <>
          <dl className="card pad-s col" style={{ background: "var(--surface-2)", boxShadow: "none", gap: 8 }}>
            {given.lines.map((l) => <div key={l.question}><dt className="tiny"><bdi>{l.question}</bdi></dt><dd dir="auto">{l.answer}</dd></div>)}
          </dl>
          {given.confirmedOn !== null ? <p className="tiny">{rich("health.confirmedOn", { day: f.day(given.confirmedOn) })}{given.keptUntil !== null && !given.waiting ? <> {rich("health.keptUntil", { day: f.dayYear(given.keptUntil) })}</> : null}</p> : null}
          {given.waiting ? <Note tone="t-info" icon="clock">{t(given.yours ? "health.yoursToAgree" : "health.waitsForOther")}</Note> : null}
          {given.waiting && given.yours && form !== null ? (
            <>
              {box}
              <div><Btn small kind="primary" busy={busy} onClick={() => (agreed ? run(async () => { await port.agreeHealth("agree", form.version, given.seen, forId); return t("health.saved"); }) : setProblem(t("health.agreeFirst")))}>{t("health.agree")}</Btn></div>
            </>
          ) : null}
          {alert}
          <div className="row wrap">
            {form !== null && view.stop === null ? <Btn small icon="pencil" onClick={() => { setValues(given.values); setOpen(true); }}>{t("health.update")}</Btn> : null}
            {form !== null && view.stop === null && !given.waiting ? <Btn small icon="check" busy={busy} onClick={() => run(async () => { await port.agreeHealth("confirm", form.version, given.seen, forId); return t("health.stillRightDone"); })}>{t("health.stillRight")}</Btn> : null}
            <Btn small kind="danger" icon="trash-2" busy={busy} onClick={() => run(async () => { await port.dropHealth(forId); return t("health.dropped"); })}>{t("health.drop")}</Btn>
          </div>
        </>
      )}
    </Card>
  );
}
