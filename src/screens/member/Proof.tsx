/** The page a letter from the studio opens: one document for a cancellation with a serious reason, seen by the owner alone. */
import { useRef, useState } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { Loading, Offline } from "../../components/States.tsx";
import { Btn, Icon, Mono, Note } from "../../components/ui.tsx";
import { Refused, type ProofPage } from "../../data/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { NotFound } from "./NotFound.tsx";
import { SignInFirst } from "./SignInFirst.tsx";

const KINDS = ["application/pdf", "image/jpeg", "image/png"];

export default function Proof({ port, studio, rest }: MemberScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const me = useApp((s) => s.me);
  const read = useAsync(async () => (me === null || rest === null ? null : port.proof(rest)), [port, me?.id, rest]);
  const [newer, setNewer] = useState<ProofPage | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [again, setAgain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const write = studio.email === null ? null : <p className="tiny">{rich("proof.write", { email: studio.email })}</p>;
  if (me === null) return <div className="narrow"><SignInFirst title={t("proof.title")} view="proof" rest={rest} /></div>;
  if (read.status === "waiting") return <div className="narrow col"><h1 className="h1">{t("proof.title")}</h1><Note>{rich("state.waiting", { contact: studio.email ?? studio.name })}</Note></div>;
  if (read.status === "error") return <div className="narrow"><Offline error={read.error} onRetry={read.reload} /></div>;
  if (read.status !== "ready") return <Loading />;
  const page = newer ?? read.value;
  if (page === null) return <NotFound />;
  const send = async () => {
    if (file === null) return setProblem(t("proof.chooseFirst"));
    if (!KINDS.includes(file.type)) return setProblem(t("proof.wrongKind"));
    setBusy(true);
    setProblem(null);
    try {
      setNewer(await port.sendProof(page.request, file));
      setFile(null);
      setAgain(false);
    } catch (error) {
      if (error instanceof Refused) read.reload();
      setProblem(t(error instanceof Refused ? "proof.refused" : "proof.failed"));
    } finally {
      setBusy(false);
    }
  };
  const owner = <p className="tiny row" style={{ gap: 6 }}><Icon name="lock" size={14} /><span>{t("proof.owner")}</span></p>;
  return (
    <div className="narrow col" style={{ gap: 18 }}>
      <div>
        <span className="eyebrow">{page.plan} · {page.request}</span>
        <h1 className="h1">{t("proof.title")}</h1>
        <p className="sub">{rich("proof.arrived", { when: f.when(page.receivedAt) })}</p>
      </div>
      {page.state === "decided" ? <Note tone="t-n" icon="lock"><b>{t("proof.decided")}</b> {t("proof.decidedSub")}</Note> : page.state === "expired" ? (
        <><Note tone="t-warn" icon="clock">{rich("proof.expired", { when: f.when(page.until) })}</Note>{write}</>
      ) : page.state === "sent" && page.file !== null && !again ? (
        <>
          <Note tone="t-pos" icon="file-check" live><b>{page.file.name === null ? t("proof.receivedOne") : rich("proof.received", { file: <Mono key="f">{page.file.name}</Mono> })}</b>{page.file.at === null ? "" : <>, <Mono>{f.when(page.file.at)}</Mono></>}. {t("proof.receivedSub")}</Note>
          {owner}
          <div><Btn small onClick={() => setAgain(true)}>{t("proof.replace")}</Btn></div>
        </>
      ) : (
        <>
          <Note icon="file-text">{t("proof.ask")}</Note>
          <div className="card pad col" style={{ gap: 10, borderStyle: "dashed", borderColor: "var(--border-control)", alignItems: "center", textAlign: "center" }}>
            <Icon name="file-up" size={30} style={{ color: "var(--accent)" }} />
            <b>{t("proof.one")}</b>
            <input ref={pick} type="file" hidden accept={KINDS.join(",")} aria-label={t("proof.choose")} onChange={(e) => { setFile(e.target.files?.[0] ?? null); setProblem(null); }} />
            {file !== null ? <p role="status"><Mono>{file.name}</Mono></p> : null}
            <Btn icon="paperclip" onClick={() => pick.current?.click()}>{t(file === null ? "proof.choose" : "proof.chooseOther")}</Btn>
          </div>
          {owner}
          {problem !== null ? <Note tone="t-danger" icon="circle-alert" alert>{problem}</Note> : null}
          <Btn kind="primary" icon="send" busy={busy} onClick={() => void send()}>{t("proof.send")}</Btn>
          <p className="tiny">{rich("proof.until", { when: f.when(page.until) })}</p>
        </>
      )}
    </div>
  );
}
