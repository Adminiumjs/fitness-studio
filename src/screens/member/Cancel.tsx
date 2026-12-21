/**
 * "Verträge hier kündigen": the page that link opens, signed in or not, with nothing between. It holds what the law asks
 * for and nothing else: the type (and the reason of an extraordinary one), the name, the e-mail for the confirmation,
 * which membership, the wished end, and one button. No offer, no question why, no pause. Once sent, the declaration is
 * shown with the moment it arrived, to save or print; the confirmation goes by e-mail at once.
 */
import { checkCancellation, type FieldProblem } from "@adminiumjs/legal-kit";
import { useEffect, useRef, useState, type FormEvent } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { Loading } from "../../components/States.tsx";
import { Btn, Field, Icon, Mono, Note, Radio, TextField } from "../../components/ui.tsx";
import type { CancelReceipt, Me, MemberPort, Studio } from "../../data/port.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";

type Wrong = Partial<Record<"name" | "email" | "reason" | "endsOn", MessageKey>>;
const says = (field: "name" | "email" | "reason", p: FieldProblem): MessageKey =>
  field === "email" ? "signin.errEmail" : p === "missing" ? (field === "name" ? "account.nameEmpty" : "leave.errReason") : p === "digits" ? "leave.errDigits" : p === "too-long" ? "leave.errLong" : "leave.errPlain";

export function PrintButton() {
  const { t } = useI18n();
  return <Btn icon="printer" onClick={() => window.print()}>{t("leave.print")}</Btn>;
}

function Form({ port, studio, me, held, onSent }: { port: MemberPort; studio: Studio; me: Me | null; held: { name: string; example: string | null }; onSent: (r: CancelReceipt) => void }) {
  const { t, rich, locale } = useI18n();
  const [kind, setKind] = useState<"ordinary" | "extraordinary">("ordinary");
  const [reason, setReason] = useState("");
  const [name, setName] = useState(me?.name ?? "");
  const [email, setEmail] = useState(me?.email ?? "");
  const [contract, setContract] = useState(held.name);
  const [onDay, setOnDay] = useState(false);
  const [day, setDay] = useState("");
  const [wrong, setWrong] = useState<Wrong>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  // The first field with a problem takes the keyboard.
  useEffect(() => {
    if (Object.keys(wrong).length > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [wrong]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = checkCancellation({ kind, name, email, reason: kind === "extraordinary" ? reason : null, endsOn: onDay ? day : null });
    const next: Wrong = {};
    for (const f of ["name", "email", "reason"] as const) if (found[f] !== undefined) next[f] = says(f, found[f]);
    if (onDay && (found.endsOn !== undefined || day === "")) next.endsOn = "leave.errDay";
    setWrong(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    setFailed(false);
    try {
      onSent(await port.cancelContract({ kind, reason: kind === "extraordinary" ? reason.replace(/\s+/g, " ").trim() : null, name: name.trim(), email: email.trim(), contract: contract.trim(), endsOn: onDay ? day : null }, locale));
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  const err = (f: keyof Wrong) => (wrong[f] === undefined ? undefined : t(wrong[f]));
  return (
    <>
      <h1 className="h1">{t("leave.title")}</h1>
      <form ref={form} className="col" style={{ gap: 18 }} aria-label={t("leave.title")} noValidate onSubmit={(e) => void submit(e)}>
        <fieldset className="col" style={{ gap: 8 }} data-field="kind">
          <legend className="lbl" style={{ marginBottom: 8 }}>{t("leave.kind")}</legend>
          <Radio name="kind" checked={kind === "ordinary"} onChange={() => setKind("ordinary")} label={t("leave.ordinary")} />
          <Radio name="kind" checked={kind === "extraordinary"} onChange={() => setKind("extraordinary")} label={t("leave.extraordinary")} />
          {kind === "extraordinary" ? (
            <div style={{ paddingInlineStart: 30 }}>
              <Field label={t("leave.reason")} error={err("reason")}>{(p) => <textarea className="in" rows={3} dir="auto" maxLength={500} {...p} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
            </div>
          ) : null}
        </fieldset>
        <div data-field="name"><TextField label={t("account.name")} autoComplete="name" dir="auto" maxLength={120} error={err("name")} value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div data-field="email"><TextField label={t("leave.email")} type="email" autoComplete="email" dir="ltr" maxLength={254} error={err("email")} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div data-field="contract"><TextField label={t("leave.contract")} dir="auto" maxLength={120} placeholder={held.example === null ? undefined : t("leave.contractHint", { name: held.example })} value={contract} onChange={(e) => setContract(e.target.value)} /></div>
        <fieldset className="col" style={{ gap: 8 }} data-field="end">
          <legend className="lbl" style={{ marginBottom: 8 }}>{t("leave.end")}</legend>
          <Radio name="end" checked={!onDay} onChange={() => setOnDay(false)} label={t("leave.earliest")} />
          <Radio name="end" checked={onDay} onChange={() => setOnDay(true)} label={t("leave.onDay")} />
          {onDay ? <div style={{ paddingInlineStart: 30 }}><TextField label={t("leave.day")} type="date" className="m" error={err("endsOn")} value={day} onChange={(e) => setDay(e.target.value)} /></div> : null}
        </fieldset>
        {failed ? <Note tone="t-danger" icon="circle-alert" alert>{studio.email === null ? t("leave.failedPlain") : rich("leave.failed", { email: studio.email })}</Note> : null}
        <Btn kind="primary" type="submit" busy={busy} style={{ minHeight: 48, fontSize: 15, alignSelf: "flex-start" }}>{t("leave.do")}</Btn>
      </form>
    </>
  );
}

export default function Cancel({ port, studio }: MemberScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const me = useApp((s) => s.me);
  // Signed in with one membership: its name stands in the field already. Whatever fails here, the page still opens.
  const held = useAsync(async () => {
    const [plans, wallet] = await Promise.all([port.prices().then((x) => x.plans, () => []), me === null || me.paidBy !== null ? null : port.wallet().catch(() => null)]);
    const running = wallet?.memberships.filter((m) => m.state !== "ended") ?? [];
    const one = running.length === 1 ? running[0]! : null;
    return { name: one === null ? "" : one.forName === null ? one.plan : `${one.plan} · ${one.forName}`, example: plans[0]?.name ?? null };
  }, [port, me?.id]);
  const [sent, setSent] = useState<CancelReceipt | null>(null);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (sent === null) return;
    window.scrollTo?.(0, 0);
    head.current?.focus({ preventScroll: true });
  }, [sent]);
  if (sent === null) return <div className="narrow col" style={{ gap: 18 }}>{held.status === "loading" ? <Loading /> : <Form key={me?.id ?? ""} port={port} studio={studio} me={me} held={held.status === "ready" ? held.value : { name: "", example: null }} onSent={setSent} />}</div>;
  const rows: [string, React.ReactNode][] = [
    [t("leave.received"), <Mono key="r">{f.when(sent.receivedAt)}</Mono>],
    [t("leave.kind"), t(sent.kind === "ordinary" ? "leave.ordinary" : "leave.extraordinary")],
    ...(sent.reason === null ? [] : [[t("leave.reason"), <span key="w" dir="auto">{sent.reason}</span>] as [string, React.ReactNode]]),
    [t("account.name"), sent.name],
    ...(sent.contract === "" ? [] : [[t("leave.contract"), sent.contract] as [string, React.ReactNode]]),
    [t("leave.end"), sent.endsOn === null ? t("leave.earliest") : <Mono key="d">{f.dayYear(sent.endsOn)}</Mono>],
  ];
  return (
    <div className="narrow col" style={{ gap: 18 }}>
      <div className="col" style={{ gap: 8 }} role="status">
        <Icon name="circle-check" size={34} style={{ color: "var(--pos)" }} />
        <h1 className="h1" ref={head} tabIndex={-1}>{t("leave.after")}</h1>
        <p><Mono>{f.when(sent.receivedAt)}</Mono></p>
      </div>
      <section className="card pad col" style={{ gap: 4 }}>
        <h2 className="h3">{t("leave.declaration")}</h2>
        <dl className="said">
          {rows.map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      </section>
      <div className="row wrap no-print"><PrintButton /></div>
      <p>{rich("leave.sent", { email: <span key="e" dir="ltr" className="m">{sent.sentTo}</span> })}</p>
      {sent.kind === "extraordinary" ? <p className="tiny">{t(port.has("proof") ? "leave.weDecideProof" : "leave.weDecide")}</p> : null}
    </div>
  );
}
