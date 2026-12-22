/** Somebody asks to follow this person's classes, or to go on now that they are of age: their own yes, or an end to it. */
import { useState, type ReactNode } from "react";

import { firstOf, Refused, SignInError, type LinkAsk, type MemberPort } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { useFormat } from "../i18n/useFormat.tsx";
import { refreshMine, say, signInThen } from "../state/app.ts";
import { Btn, Card, Note } from "./ui.tsx";

export function LinkAsks({ port, asks }: { port: MemberPort; asks: LinkAsk[] }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<ReactNode>(null);
  const answer = (ask: LinkAsk, yes: boolean) => {
    setBusy(ask.id);
    setProblem(null);
    port.answerLink(ask, yes).then(refreshMine).then(() => say(t("family.answered")), (error: unknown) =>
      setProblem(error instanceof SignInError && error.problem === "step-up" ? <>{t("account.stepUp")} <button type="button" className="link" onClick={() => signInThen("account")}>{t("nav.signIn")}</button></> : t(error instanceof Refused ? "family.refused" : "common.notSaved")),
    ).finally(() => setBusy(null));
  };
  return asks.map((ask) => (
    <Card key={ask.id}>
      <h2 className="h3">{ask.name === null ? t("family.askSomeone") : rich("family.askTitle", { name: <bdi key="n">{firstOf(ask.name)}</bdi> })}</h2>
      <p className="sub">{t("family.askSub")}{ask.until !== null ? <> {rich("family.askUntil", { day: f.day(ask.until) })}</> : null}</p>
      {problem !== null ? <Note tone="t-warn" icon="circle-alert" alert>{problem}</Note> : null}
      <div className="row wrap">
        <Btn small kind="primary" icon="check" busy={busy === ask.id} onClick={() => answer(ask, true)}>{t("family.askYes")}</Btn>
        <Btn small kind="danger" disabled={busy !== null} onClick={() => answer(ask, false)}>{t("family.askNo")}</Btn>
      </div>
    </Card>
  ));
}
