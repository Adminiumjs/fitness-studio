/**
 * Withdrawing from a contract made online, within fourteen days: a name, which contract, where the receipt goes, and one
 * button that says what it does. No reason is asked. What comes back is Adminium's sum, shown on the receipt. Whoever is
 * not signed in, or doesn't find the contract here, types it (`WithdrawNotice.tsx`).
 */
import { useState, type FormEvent } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { hrefOf } from "../../app/address.ts";
import { Loading, Nothing, Offline } from "../../components/States.tsx";
import { Btn, Go, Icon, Mono, Note, Radio, TextField } from "../../components/ui.tsx";
import { NotWithdrawn, type WithdrawReceipt } from "../../data/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { go, refreshMine, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { PrintButton } from "./Cancel.tsx";
import { masked } from "./SignIn.tsx";
import { WithdrawNotice } from "./WithdrawNotice.tsx";

export default function Withdraw({ port, studio }: MemberScreenProps) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const me = useApp((s) => s.me);
  const read = useAsync(async () => (me === null ? [] : port.withdrawable()), [port, me?.id]);
  const [name, setName] = useState(me?.name ?? "");
  const [email, setEmail] = useState(me?.email ?? "");
  const [which, setWhich] = useState<string | null>(null);
  const [wrong, setWrong] = useState<{ name?: string; email?: string }>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<NotWithdrawn["why"] | "lost" | null>(null);
  const [sent, setSent] = useState<WithdrawReceipt | null>(null);
  const [typed, setTyped] = useState(false);
  const law = <p className="tiny">{t("back.law")}</p>;
  if (me === null || typed) return <WithdrawNotice port={port} studio={studio} />;
  if (sent !== null)
    return (
      <div className="narrow col" style={{ gap: 14 }}>
        <div className="col" style={{ gap: 6 }} role="status">
          <Icon name="circle-check" size={30} style={{ color: "var(--pos)" }} />
          <h1 className="h2">{t("back.received")}</h1>
          <p><Mono>{f.when(sent.receivedAt)}</Mono></p>
        </div>
        <div>
          <p className="line"><span className="grow">{t("back.contract")}</span><span>{sent.what}</span></p>
          {sent.used !== null && sent.of !== null ? <p className="line"><span className="grow">{t("back.used")}</span><span>{rich("back.usedOf", { n: sent.used, of: sent.of })}</span></p> : null}
          {sent.refund !== null ? (
            <p className="line">
              <span className="grow">{t("back.refund")}</span>
              <span><b className="m">{f.money(sent.refund)}</b>{sent.paid !== null && sent.used !== null && sent.of !== null ? <> = <Mono>{`${f.money(sent.paid)} × ${String(sent.of - sent.used)}/${String(sent.of)}`}</Mono></> : null}</span>
            </p>
          ) : null}
        </div>
        <p className="tiny">{t(sent.refund === null ? "back.refundSoon" : "back.refundBy")}</p>
        <div className="row wrap no-print"><PrintButton /><Btn kind="quiet" onClick={() => go("membership")}>{t("join.toMembership")}</Btn></div>
        <p className="tiny">{rich("back.copy", { email: <span key="e" dir="ltr">{masked(sent.sentTo)}</span> })}</p>
      </div>
    );
  if (read.status === "error") return <Offline error={read.error} onRetry={read.reload} />;
  if (read.status !== "ready") return <Loading />;
  const chosen = read.value.find((w) => w.id === which) ?? read.value[0];
  if (chosen === undefined)
    return (
      <div className="narrow col">
        <h1 className="h1">{t("withdraw.title")}</h1>
        <Nothing
          title={t("back.none")}
          action={
            <div className="row wrap">
              <Btn small onClick={() => setTyped(true)}>{t("back.other")}</Btn>
              <Go className="link" href={hrefOf("cancel")} onGo={() => go("cancel")}>{t("legal.cancel")}</Go>
            </div>
          }
        >
          {t("back.noneSub")}
        </Nothing>
        {law}
      </div>
    );
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next = { ...(name.trim() === "" ? { name: t("account.nameEmpty") } : {}), ...(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? {} : { email: t("signin.errEmail") }) };
    setWrong(next);
    if (Object.keys(next).length > 0) return;
    setBusy(true);
    setFailed(null);
    try {
      const receipt = await port.withdraw(chosen, name.trim(), email.trim(), locale);
      setSent(receipt);
      window.scrollTo?.(0, 0);
      await refreshMine();
    } catch (error) {
      setFailed(error instanceof NotWithdrawn ? error.why : "lost");
      // Classes booked ahead with it may be cancelled by now, whatever came of the rest.
      await refreshMine().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="narrow col" style={{ gap: 18 }} noValidate onSubmit={(e) => void submit(e)}>
      <h1 className="h1">{t("withdraw.title")}</h1>
      <TextField label={t("account.name")} autoComplete="name" dir="auto" error={wrong.name} value={name} onChange={(e) => setName(e.target.value)} />
      <fieldset className="col" style={{ gap: 8 }}>
        <legend className="lbl" style={{ marginBottom: 8 }}>{t("back.which")}</legend>
        {read.value.map((w) => <Radio key={w.id} name="contract" checked={w.id === chosen.id} onChange={() => setWhich(w.id)} label={rich(w.kind === "pack" ? "back.bought" : "back.joined", { name: <span key="n">{w.name}</span>, when: f.when(w.madeAt) })} sub={rich("back.until", { amount: f.money(w.price), day: f.day(w.until) })} />)}
      </fieldset>
      <TextField label={t("back.email")} type="email" autoComplete="email" dir="ltr" error={wrong.email} value={email} onChange={(e) => setEmail(e.target.value)} />
      <p className="tiny">{t("back.cancels")} {t(chosen.kind === "pack" ? "back.paysPack" : "back.paysDays")}</p>
      {failed !== null ? <Note tone="t-danger" icon="circle-alert" alert>{failed !== "lost" ? t(`back.${failed}`) : studio.email === null ? t("leave.failedPlain") : rich("leave.failed", { email: studio.email })}</Note> : null}
      <Btn kind="primary" type="submit" busy={busy} style={{ minHeight: 48, alignSelf: "flex-start" }}>{t("back.do")}</Btn>
      {law}
    </form>
  );
}
