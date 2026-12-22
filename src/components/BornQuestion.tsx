/**
 * A date of birth, asked where it is first needed: before somebody buys for themselves, or for a class that is for an age.
 * It is kept once, and what it was needed for goes on from there.
 */
import { useState } from "react";

import type { MemberPort } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { useFormat } from "../i18n/useFormat.tsx";
import { useApp } from "../state/app.ts";
import { Btn, Note, TextField } from "./ui.tsx";

export function BornQuestion({ port, forId, name, why, onKept }: { port: MemberPort; forId: string | null; name: string | null; why: "buy" | "class" | "child"; onKept: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const studio = useApp((s) => s.studio);
  const [born, setBorn] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const today = f.dayOf(new Date(port.now()).toISOString());
  if (!port.has("age")) return <Note>{rich("born.ask", { contact: studio?.email ?? studio?.name ?? "" })}</Note>;
  const keep = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(born) || born > today) return setProblem(t("family.errBorn"));
    setBusy(true);
    setProblem(null);
    port.saveBorn(born, forId).then(onKept, () => setProblem(t("common.notSaved"))).finally(() => setBusy(false));
  };
  return (
    <div className="card pad-s col" style={{ gap: 10 }} data-born="">
      <b>{name === null ? t("born.title") : t("born.titleFor", { name })}</b>
      <p className="tiny">{t(why === "buy" ? "born.whyBuy" : why === "child" ? "born.whyChild" : "born.whyClass")}</p>
      <TextField label={t("family.born")} type="date" className="m" autoComplete={name === null ? "bday" : "off"} max={today} error={problem ?? undefined} value={born} onChange={(e) => { setBorn(e.target.value); setProblem(null); }} />
      <Btn kind="primary" busy={busy} onClick={keep}>{t("rules.continue")}</Btn>
    </div>
  );
}
