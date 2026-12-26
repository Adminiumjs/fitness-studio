/**
 * What somebody holds and owes: their memberships and those they pay for, packs, fees, a returned debit, receipts, and the
 * two ways out of a contract. Each button is one Adminium allows for this membership and this person; whoever only uses
 * what another person pays for sees what it is and who holds it, and no button.
 */
import { useState, type ReactNode } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { hrefOf } from "../../app/address.ts";
import { Loading, Nothing, Offline } from "../../components/States.tsx";
import { Btn, Card, Chip, Go, Icon, IconBtn, LineLink, Mono, Note } from "../../components/ui.tsx";
import { Refused, type FeeView, type MembershipView, type PackView, type Receipt, type Withdrawn } from "../../data/port.ts";
import { ordinal } from "../../i18n/ordinal.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { go, refreshMine, say, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { PauseSheet } from "./PauseSheet.tsx";
import { SignInFirst } from "./SignInFirst.tsx";

const RECEIPTS = 4;

export default function Membership({ port, studio }: MemberScreenProps) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const me = useApp((s) => s.me);
  const read = useAsync(async () => (me === null ? null : port.wallet()), [port, me]);
  const [pausing, setPausing] = useState<MembershipView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [answered, setAnswered] = useState<{ plan: string; from: number; to: number; on: string; yes: boolean } | null>(null);
  const [all, setAll] = useState(false);
  if (me === null) return <SignInFirst title={t("nav.membership")} view="membership" />;
  if (read.status === "error") return <><h1 className="h1">{t("nav.membership")}</h1><Offline error={read.error} onRetry={read.reload} /></>;
  if (read.status !== "ready" || read.value === null) return <Loading />;
  const wallet = read.value;

  /** Do it, go where Adminium sends the person, or read everything again. */
  const run = (id: string, work: () => Promise<{ url: string | null } | void>, then?: ReactNode) => {
    setBusy(id);
    work().then(async (r) => {
      if (r != null && r.url !== null) window.location.assign(r.url);
      else {
        await refreshMine();
        read.reload();
        if (then !== undefined) say(then);
      }
    }, (error: unknown) => {
      if (!(error instanceof Refused)) return say(t("common.notSaved"));
      read.reload();
      say(t("fee.askPay"));
    }).finally(() => setBusy(null));
  };
  const packLine = (p: PackView) => (p.state === "waiting" && p.usableFrom !== null ? rich("money.packFrom", { left: p.left, of: p.classes, day: f.day(p.usableFrom) }) : p.until === null ? rich("money.packLeft", { left: p.left, of: p.classes }) : rich("money.packLeftUntil", { left: p.left, of: p.classes, day: f.date(p.until) }));

  if (me.paidBy !== null) {
    const mine = wallet.packs.filter((p) => p.from !== null && p.state !== "withdrawn");
    return (
      <>
        <h1 className="h1">{t("money.forYou")}</h1>
        <Card>
          <h2 className="h3">{t("money.fromForYou", { name: me.paidBy })}</h2>
          {mine.length + wallet.memberships.length === 0 ? <p className="tiny">{t("money.nothingForYou")}</p> : null}
          {wallet.memberships.map((m) => <div key={m.id} className="row"><Icon name="gift" size={20} style={{ color: "var(--accent)" }} /><b className="grow">{m.plan}</b></div>)}
          {mine.map((p) => (
            <div key={p.id} className="row">
              <Icon name="gift" size={20} style={{ color: "var(--accent)" }} />
              <span className="grow"><b>{p.name}</b><span className="tiny" style={{ display: "block" }}>{packLine(p)}</span></span>
            </div>
          ))}
          <p className="tiny">{t("money.teen", { name: me.paidBy })}</p>
        </Card>
      </>
    );
  }

  const status = (m: MembershipView) => {
    switch (m.state) {
      case "paused": return <Chip tone="t-n" icon="circle-pause">{t("money.paused", { day: f.day(m.pause?.until ?? m.paidThrough ?? "") })}</Chip>;
      case "scheduled": return <Chip tone="t-info" icon="calendar-check">{m.startsOn === null ? t("money.scheduled") : t("money.starts", { day: f.day(m.startsOn) })}</Chip>;
      case "ending": return <Chip tone="t-warn" icon="calendar-x">{m.endsOn === null ? t("money.ending") : t("money.ends", { day: f.day(m.endsOn) })}</Chip>;
      case "past_due": return <Chip tone="t-danger" icon="circle-alert">{t("money.due")}</Chip>;
      case "ended": return <Chip tone="t-n">{t("money.ended")}</Chip>;
      default: return <Chip tone="t-pos" icon="circle-check">{m.paidThrough === null ? t("money.active") : t("money.activeTo", { day: f.day(m.paidThrough) })}</Chip>;
    }
  };
  const payLine = (m: MembershipView) =>
    m.mandate !== null ? (
      <>{rich("money.mandate", { ref: m.mandate.ref })}{m.mandate.nextDebit !== null && m.state !== "past_due" ? <> · {rich("money.nextDebit", { day: f.day(m.mandate.nextDebit) })}</> : null} · {t("mandate.noticeSub", { days: f.count(m.mandate.noticeDays, "day") })}</>
    ) : (
      <>{m.service === null ? null : <>{t(`money.by.${m.service}`)}{m.renewalDay !== null ? " · " : ""}</>}{m.renewalDay !== null ? rich("money.renewsOn", { day: ordinal(locale, m.renewalDay) }) : null}</>
    );
  const offer = (m: MembershipView) => {
    const o = m.priceOffer!;
    const answer = (yes: boolean) => run(`price-${m.id}`, async () => { await port.answerPrice(m.id, yes); setAnswered({ plan: m.plan, ...o, yes }); });
    return (
      <section key={`offer-${m.id}`} className="card pad col" style={{ gap: 10, border: "2px solid var(--accent)" }} aria-label={t("offer.label")}>
        <h2 className="h3">{rich("offer.title", { day: f.day(o.on) })}</h2>
        <p>{rich("offer.text", { plan: <span key="p">{m.plan}</span>, to: <b key="t" className="m">{f.money(o.to)}</b>, day: f.day(o.on), from: <b key="f" className="m">{f.money(o.from)}</b> })}</p>
        <p className="tiny">{port.source === "sample" ? <>{rich("offer.asked", { when: f.when(o.askedAt) })} </> : null}{m.minimumEnds !== null && m.minimumOver ? rich("offer.termOver", { day: f.dayYear(m.minimumEnds) }) : null}</p>
        <div className="row wrap">
          <Btn kind="primary" busy={busy === `price-${m.id}`} onClick={() => answer(true)}>{t("offer.yes")}</Btn>
          <Btn disabled={busy !== null} onClick={() => answer(false)}>{t("offer.no")}</Btn>
        </div>
      </section>
    );
  };
  const memberCard = (m: MembershipView) => (
    <Card key={m.id} style={{ gap: 10 }}>
      <div className="col" style={{ gap: 6, alignItems: "flex-start" }}>
        <h2 className="h2">{m.forName === null ? m.plan : t("money.planFor", { plan: m.plan, name: m.forName })}</h2>
        {status(m)}
      </div>
      {m.service !== null || m.renewalDay !== null ? <p className="tiny">{payLine(m)}</p> : null}
      {m.minimumEnds !== null ? <p className="tiny">{rich(m.minimumOver ? "money.termOver" : "money.term", { day: f.dayYear(m.minimumEnds) })}</p> : null}
      {m.pause !== null ? <p className="tiny">{rich("money.pauseLine", { from: f.day(m.pause.from), to: f.day(m.pause.until) })}{m.pause.fee !== null && m.pause.paidAt !== null ? <> · {rich("money.pauseFee", { fee: f.money(m.pause.fee), day: f.day(m.pause.paidAt) })}</> : null}{m.pause.used !== null ? <> · {rich("money.pausesUsed", { n: m.pause.used, of: m.pause.perYear })}</> : null}</p> : null}
      {m.firstCharge !== null ? <p className="tiny">{rich("money.firstCharge", { amount: f.money(m.firstCharge.amount), day: f.day(m.firstCharge.on), when: f.when(m.joinedAt) })}</p> : null}
      {m.state === "ending" && m.endsOn !== null ? <p className="tiny">{m.cancelledAt !== null ? <>{rich("money.youCancelled", { when: f.when(m.cancelledAt) })} </> : null}{rich("money.bookUntil", { day: f.day(m.endsOn) })}</p> : null}
      {m.service !== null && m.service !== "stripe" && m.state === "active" && !m.actions.includes("pause") && port.has("pause") ? <Note tone="t-n" icon="circle-pause">{t("service.noPause", { service: t(`service.${m.service}.name`) })} {t("money.askStudio")}</Note> : null}
      {m.actions.some((a) => a === "pause" || a === "pay-pause" || a === "resume" || a === "manage" || a === "pay" || a === "undo-cancel") ? (
        <div className="row wrap">
          {m.actions.includes("pay") ? <Btn small kind="primary" onClick={() => run(m.id, () => port.payDue(m.id))}>{t("money.pay")}</Btn> : null}
          {m.actions.includes("pause") && port.has("pause") ? <Btn small icon="circle-pause" onClick={() => setPausing(m)}>{t("money.pause")}</Btn> : null}
          {m.actions.includes("pay-pause") ? <Btn small kind="primary" busy={busy === `fee-${m.id}`} onClick={() => run(`fee-${m.id}`, () => port.payPause(m.id))}>{t("pause.payFee")}</Btn> : null}
          {m.actions.includes("resume") ? <Btn small busy={busy === `on-${m.id}`} onClick={() => run(`on-${m.id}`, () => port.resume(m.id), t("pause.ended", { plan: m.plan }))}>{t("pause.end")}</Btn> : null}
          {m.actions.includes("undo-cancel") ? <Btn small busy={busy === `keep-${m.id}`} onClick={() => run(`keep-${m.id}`, () => port.keep(m.id), t("money.kept", { plan: m.plan }))}>{t("money.keep")}</Btn> : null}
          {m.actions.includes("manage") ? <Btn small kind="quiet" icon="external-link" busy={busy === m.id} onClick={() => run(m.id, () => port.manage(m.id))}>{m.service === "paypal" || m.service === "gocardless" ? t("money.card", { service: t(`service.${m.service}.name`) }) : t("money.cardStripe")}</Btn> : null}
        </div>
      ) : null}
    </Card>
  );
  const feeRow = (x: FeeView) => (
    <div key={x.id} className="card pad-s col" style={{ gap: 6 }}>
      <div className="row">
        <span className="grow"><b>{rich("fee.title", { amount: f.money(x.amount) })}</b> · {x.title} <Mono>{f.day(x.classAt)}</Mono></span>
        {x.state === "unpaid" ? !wallet.payOnline ? null : <Btn small kind="primary" busy={busy === x.id} aria-label={t("fee.payThis", { amount: f.money(x.amount), title: x.title })} onClick={() => run(x.id, () => port.pay({ fee: x.id }), t("fee.paid"))}>{t("money.pay")}</Btn> : <Chip>{t("fee.notSent")}</Chip>}
      </div>
      {x.state === "unpaid" ? !wallet.payOnline ? <p>{t("fee.askPay")}</p> : x.sentAt !== null ? <p className="tiny">{rich("fee.sent", { when: f.when(x.sentAt) })}</p> : null : x.waiveUntil !== null ? <p className="tiny">{rich(wallet.payOnline ? "fee.window" : "fee.windowAsk", { when: f.when(x.waiveUntil) })}</p> : null}
      <p className="tiny">{t("fee.less")} {studio.email !== null ? <a href={`mailto:${studio.email}?subject=${encodeURIComponent(`${t("fee.subject")}: ${x.title}, ${f.day(x.classAt)}`)}`}>{t("fee.tell")}</a> : null}</p>
    </div>
  );
  const receiptRow = (r: Receipt) => (
    <li key={r.id} className="row" style={{ padding: "9px 0", borderTop: "1px solid var(--border)" }}>
      <Icon name="receipt-text" size={17} style={{ color: "var(--fg-muted)" }} />
      <span className="grow">
        <span style={{ fontWeight: 600 }}>{r.flatFee ? `${t("fee.subject")} · ` : ""}{r.what}{r.forName !== null ? ` · ${t("mine.for", { name: r.forName })}` : ""}{r.span !== null ? ` · ${f.day(r.span.from)} – ${f.day(r.span.to)}` : ""}</span>
        <span className="tiny" style={{ display: "block" }}><Mono>{f.day(r.paidAt)}</Mono>{r.service !== null ? ` · ${t(`service.${r.service}.name`)}` : ""} · {t("money.soldBy", { studio: studio.name })}</span>
      </span>
      <b className="m">{f.money(r.amount)}</b>
      {r.document ? <IconBtn icon="download" kind="quiet" small label={t("money.download", { what: r.what, day: f.day(r.paidAt) })} onClick={() => void port.receipt(r.id).then((blob) => save(blob, `${r.id}.txt`), () => say(t("common.notSaved")))} /> : null}
    </li>
  );
  const back = (w: Withdrawn) => (
    <div key={w.id} className="col" style={{ gap: 8 }}>
      <Note icon="undo-2">{rich("money.refundBy", { amount: f.money(w.refund), day: f.day(w.refundBy) })}</Note>
      {w.refundedAt !== null ? <Note tone="t-pos" icon="circle-check">{rich("money.refunded", { when: f.when(w.refundedAt) })}</Note> : null}
    </div>
  );
  const packs = wallet.packs.filter((p) => p.state !== "used");
  const until = [...wallet.memberships.map((m) => m.withdrawUntil), ...wallet.packs.map((p) => p.withdrawUntil)].filter((d): d is string => d !== null).sort().at(-1);
  const running = wallet.memberships.filter((m) => m.state !== "ended");
  return (
    <>
      <h1 className="h1">{t("nav.membership")}</h1>
      {wallet.owed.map((o) => (
        <Note key={o.id} tone="t-danger" icon="circle-alert" alert>
          <b>{o.bankCharge > 0 ? rich("owed.text", { amount: f.money(o.amount), charge: f.money(o.bankCharge) }) : rich("owed.textPlain", { amount: f.money(o.amount) })}</b>
          <div style={{ marginTop: 8 }}>{!wallet.payOnline ? t("fee.askPay") : <Btn small kind="primary" busy={busy === o.id} onClick={() => run(o.id, () => port.pay({ owed: o.id }), t("owed.paid"))}>{t("owed.pay", { amount: f.money(o.total) })}</Btn>}</div>
        </Note>
      ))}
      {wallet.withdrawals.map(back)}
      {answered !== null ? (
        <Note tone={answered.yes ? "t-pos" : "t-info"} icon={answered.yes ? "circle-check" : "info"} live>
          {answered.yes ? rich("offer.accepted", { plan: <span key="p">{answered.plan}</span>, to: f.money(answered.to), day: f.day(answered.on) }) : rich("offer.kept", { from: f.money(answered.from) })}
        </Note>
      ) : null}
      <div className="split flow" style={{ "--split": "minmax(0, 1.4fr) minmax(0, 1fr)" } as React.CSSProperties}>
        <div className="col">
          {wallet.memberships.filter((m) => m.priceOffer !== null && m.actions.includes("accept-price")).map(offer)}
          {running.length === 0 ? <Nothing title={t("money.none")} action={<Btn small kind="primary" onClick={() => go("prices")}>{t("price.see")}</Btn>}>{t("money.noneSub")}</Nothing> : running.map(memberCard)}
          {wallet.receipts.length > 0 ? (
            <Card>
              <h2 className="h3">{t("money.receipts")}</h2>
              <ul>{(all ? wallet.receipts : wallet.receipts.slice(0, RECEIPTS)).map(receiptRow)}</ul>
              {wallet.receipts.length > RECEIPTS && !all ? <Btn small kind="quiet" onClick={() => setAll(true)}>{t("mine.more", { n: wallet.receipts.length - RECEIPTS })}</Btn> : null}
            </Card>
          ) : null}
        </div>
        <div className="col">
          <Card className={wallet.fees.length > 0 ? "first" : undefined}>
            <h2 className="h3">{t("money.toPay")}</h2>
            {wallet.fees.length === 0 ? <p className="tiny">{t(wallet.owed.length > 0 ? "money.above" : "money.nothing")}</p> : wallet.fees.map(feeRow)}
          </Card>
          <Card>
            <h2 className="h3">{t("price.packs")}</h2>
            {packs.length === 0 ? <Nothing title={t("money.noPacks")} action={<Go className="link" href={hrefOf("prices")} onGo={() => go("prices")}>{t("price.see")}</Go>}>{t("money.noPacksSub")}</Nothing> : packs.map((p) => (
              <div key={p.id} className="row">
                {p.state === "withdrawn" ? <Icon name="ticket" size={18} style={{ color: "var(--fg-muted)" }} /> : null}
                <span className="grow">
                  <b>{p.name}{p.forName !== null ? ` · ${t("mine.for", { name: p.forName })}` : ""}</b>
                  <span className="tiny" style={{ display: "block" }}>{p.state === "withdrawn" ? p.endedAt !== null ? rich("money.packWithdrawn", { when: f.when(p.endedAt) }) : null : p.left === null ? rich("money.packBought", { n: p.classes, day: f.day(p.boughtAt) }) : packLine(p)}</span>
                </span>
                {p.state === "withdrawn" ? <Chip>{t("money.ended")}</Chip> : null}
              </div>
            ))}
          </Card>
          <Card>
            <h2 className="h3">{t("money.contracts")}</h2>
            <div>
              <LineLink href={hrefOf("cancel")} onGo={() => go("cancel")}>{t("legal.cancel")}</LineLink>
              {until !== undefined ? <LineLink href={hrefOf("withdraw")} onGo={() => go("withdraw")} sub={rich("money.withdrawSub", { day: f.day(until) })}>{t("withdraw.title")}</LineLink> : null}
            </div>
          </Card>
        </div>
      </div>
      {pausing !== null ? <PauseSheet port={port} studio={studio} membership={pausing} onClose={() => setPausing(null)} onDone={read.reload} /> : null}
    </>
  );
}

/** Hand a file to the browser to keep. */
export function save(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
