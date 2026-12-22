/** Drafts of the legal texts for the law the studio chose: read here, copied from here, and published by nobody but the owner. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Icon, Note } from "../../../components/ui.tsx";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { Row } from "../../../data/rows.ts";
import { draftsFor, filled, type Draft } from "../../../legal/drafts.ts";
import { TextArea } from "../../../staff/parts.tsx";

const LABEL: Record<Exclude<Draft["kind"], "house_rules">, MessageKey> = { legal_notice: "lawset.legal_notice", terms: "lawset.terms", withdrawal_info: "lawset.withdrawal_info", privacy: "lawset.privacy", accessibility: "lawset.accessibility" };

export function Drafts({ profile, settings }: { profile: string; settings: Row }) {
  const { t, locale } = useI18n();
  const f = useFormat();
  type Legal = Draft & { kind: keyof typeof LABEL };
  const [open, setOpen] = useState<Legal | null>(null);
  const [said, setSaid] = useState<MessageKey | null>(null);
  const drafts = draftsFor(profile).filter((d): d is Legal => d.kind !== "house_rules");
  if (drafts.length === 0) return null;
  const text = open === null ? "" : filled(open, settings, (n) => f.money(n));
  const copy = () => {
    // A browser may refuse, or have no clipboard at all on a plain address.
    void Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => setSaid("lawset.copied"), () => setSaid("lawset.copyFailed"));
  };
  return (
    <div className="col" style={{ gap: 8 }}>
      <h3 className="lbl">{t("lawset.drafts")}</h3>
      <p className="tiny">{t("lawset.draftsSub")}</p>
      <div className="row wrap">
        {drafts.map((d) => (
          <Btn key={d.kind} small onClick={() => { setSaid(null); setOpen(d); }}>
            <Icon name="file-text" size={15} />
            {t(LABEL[d.kind])}
          </Btn>
        ))}
      </div>
      {open === null ? null : (
        <Sheet title={t(LABEL[open.kind])} onClose={() => setOpen(null)} foot={<><Btn kind="quiet" onClick={() => setOpen(null)}>{t("s.cancel")}</Btn><Btn kind="primary" icon="copy" onClick={copy}>{t("lawset.copy")}</Btn></>}>
          <Note tone="t-warn" icon="triangle-alert">{t("lawset.draftIn", { language: new Intl.DisplayNames([locale], { type: "language" }).of(open.language.slice(0, 2)) ?? open.language })} {t("lawset.lawyer")}</Note>
          <div lang={open.language} dir="ltr">
            <TextArea label={t(LABEL[open.kind])} value={text} rows={18} readOnly />
          </div>
          <p role="status" className="sub">{said === null ? "" : t(said)}</p>
        </Sheet>
      )}
    </div>
  );
}
