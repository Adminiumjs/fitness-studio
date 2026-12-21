/**
 * Withdrawing without a sign-in: a name, the contract in one's own words, and where the receipt goes. Nothing is looked
 * up, so the page says the same to everybody; the studio finds the contract and pays back what is owed.
 */
import { checkWithdrawal, type FieldProblem } from "@adminiumjs/legal-kit";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Btn, Icon, Mono, Note, TextField } from "../../components/ui.tsx";
import { TooMany, type MemberPort, type NoticeReceipt, type Studio } from "../../data/port.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useApp } from "../../state/app.ts";
import { PrintButton } from "./Cancel.tsx";
import { masked } from "./SignIn.tsx";

type Wrong = Partial<Record<"name" | "contract" | "email", MessageKey>>;
const says = (field: "name" | "contract", p: FieldProblem): MessageKey =>
  p === "missing" ? (field === "name" ? "account.nameEmpty" : "back.errContract") : p === "digits" ? "leave.errDigits" : p === "too-long" ? "leave.errLong" : "leave.errPlain";

export function WithdrawNotice({ port, studio }: { port: MemberPort; studio: Studio }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const me = useApp((s) => s.me);
  const [name, setName] = useState(me?.name ?? "");
  const [contract, setContract] = useState("");
  const [email, setEmail] = useState(me?.email ?? "");
  const [wrong, setWrong] = useState<Wrong>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<"away" | "often" | null>(null);
  const [sent, setSent] = useState<NoticeReceipt | null>(null);
  const [key, setKey] = useState(() => globalThis.crypto.randomUUID());
  const form = useRef<HTMLFormElement>(null);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (Object.keys(wrong).length > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [wrong]);
  useEffect(() => {
    if (sent === null) return;
    window.scrollTo?.(0, 0);
    head.current?.focus({ preventScroll: true });
  }, [sent]);
  if (sent !== null)
    return (
      <div className="narrow col" style={{ gap: 14 }}>
        <div className="col" style={{ gap: 6 }} role="status">
          <Icon name="circle-check" size={30} style={{ color: "var(--pos)" }} />
          <h1 className="h2" ref={head} tabIndex={-1}>{t("back.received")}</h1>
          <p><Mono>{f.when(sent.receivedAt)}</Mono></p>
        </div>
        <div>
          {sent.number !== null ? <p className="line"><span className="grow">{t("back.number")}</span><Mono>{sent.number}</Mono></p> : null}
          <p className="line"><span className="grow">{t("account.name")}</span><span dir="auto">{sent.name}</span></p>
          <p className="line"><span className="grow">{t("back.contract")}</span><span dir="auto">{sent.contract}</span></p>
        </div>
        <p className="tiny">{t("back.next")}</p>
        <div className="row wrap no-print"><PrintButton /></div>
        <p className="tiny">{rich("back.copy", { email: <span key="e" dir="ltr">{masked(sent.email)}</span> })}</p>
      </div>
    );
  const err = (field: keyof Wrong) => (wrong[field] === undefined ? undefined : t(wrong[field]));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = checkWithdrawal({ name, order_ref: contract, scope: "all", email });
    const next: Wrong = {
      ...(found.name === undefined ? {} : { name: says("name", found.name) }),
      ...(found.order_ref === undefined ? {} : { contract: says("contract", found.order_ref) }),
      ...(found.email === undefined ? {} : { email: "signin.errEmail" as const }),
    };
    setWrong(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    setFailed(null);
    try {
      setSent(await port.withdrawNotice({ name: name.trim(), contract: contract.trim(), email: email.trim() }, locale, key));
    } catch (error) {
      setFailed(error instanceof TooMany ? "often" : "away");
    } finally {
      setBusy(false);
    }
  };
  /** Anything changed is a new declaration. */
  const change = (set: (v: string) => void) => (e: { target: { value: string } }) => { set(e.target.value); setKey(globalThis.crypto.randomUUID()); };
  return (
    <form ref={form} className="narrow col" style={{ gap: 18 }} aria-label={t("withdraw.title")} noValidate onSubmit={(e) => void submit(e)}>
      <h1 className="h1">{t("withdraw.title")}</h1>
      <TextField label={t("account.name")} autoComplete="name" dir="auto" maxLength={80} error={err("name")} value={name} onChange={change(setName)} />
      <TextField label={t("back.which")} dir="auto" maxLength={40} hint={t("back.whichHint")} error={err("contract")} value={contract} onChange={change(setContract)} />
      <TextField label={t("back.email")} type="email" autoComplete="email" dir="ltr" maxLength={254} error={err("email")} value={email} onChange={change(setEmail)} />
      {failed === "often" ? <Note tone="t-warn" icon="clock" alert>{studio.email === null ? t("back.oftenPlain") : rich("back.often", { email: studio.email })}</Note> : failed === "away" ? <Note tone="t-danger" icon="circle-alert" alert>{studio.email === null ? t("leave.failedPlain") : rich("leave.failed", { email: studio.email })}</Note> : null}
      <Btn kind="primary" type="submit" busy={busy} style={{ minHeight: 48, alignSelf: "flex-start" }}>{t("back.do")}</Btn>
      <p className="tiny">{t("back.law")}</p>
    </form>
  );
}
