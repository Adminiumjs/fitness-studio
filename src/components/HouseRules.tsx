/** The studio's house rules and the typed name that signs them: on the first booking, on a join, and in the account. */
import { useState } from "react";

import type { RulesText } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { useFormat } from "../i18n/useFormat.tsx";
import { Chip, Note, TextField } from "./ui.tsx";

export function RulesList({ body }: { body: string }) {
  return (
    <ol dir="auto" className="col" style={{ gap: 4, paddingInlineStart: 18, listStyle: "decimal", fontSize: 13 }}>
      {body.split("\n").filter((l) => l.trim() !== "").map((l) => (
        <li key={l}>{l}</li>
      ))}
    </ol>
  );
}
/** What a signature says, beside the rules themselves. It never says that somebody is well, and never limits what the studio owes. */
export function RulesWords({ version }: { version: number }) {
  const { t } = useI18n();
  return (
    <div className="col" style={{ gap: 6, fontSize: 13 }}>
      <p>{t("rules.read", { n: version })}</p>
      <p>{t("rules.care")}</p>
      <p>{t("rules.liable")}</p>
    </div>
  );
}
/** A signature is a full name: a first and a family name at least. */
export const isFullName = (name: string): boolean => name.trim().split(/\s+/).filter((w) => w.length > 0).length >= 2;

export function RulesCard({ rules, name, onName, signed, signer, problem }: { rules: RulesText; name: string; onName: (name: string) => void; signed: string | null; signer: string; problem: boolean }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  return (
    <div className="card pad-s col" style={{ gap: 10, background: "var(--surface-2)", boxShadow: "none" }}>
      <div className="row wrap">
        <b className="grow">{t("rules.titleVersion", { n: rules.version, day: f.date(rules.publishedAt) })}</b>
        <Chip tone="t-acc">{t("rules.first")}</Chip>
      </div>
      <RulesList body={rules.body} />
      <RulesWords version={rules.version} />
      {signed !== null ? (
        <Note tone="t-pos" icon="circle-check" live>
          {rich("rules.signedBy", { name: <b key="n">{signer}</b>, when: f.when(signed) })}
        </Note>
      ) : (
        <TextField label={t("rules.sign")} hint={t("rules.signHint", { n: rules.version })} error={problem ? t("rules.signFull") : undefined} autoComplete="name" value={name} onChange={(e) => onName(e.target.value)} />
      )}
    </div>
  );
}
export function useSignature(initial: string) {
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState(false);
  return { name, setName: (n: string) => { setName(n); setProblem(false); }, problem, check: (): boolean => { const ok = isFullName(name); setProblem(!ok); return ok; } };
}
