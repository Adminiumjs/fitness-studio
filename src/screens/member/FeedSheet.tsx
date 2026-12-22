/** The private address a calendar app reads: whoever has it sees the classes, so it can be replaced. */
import { useState } from "react";

import { Sheet } from "../../components/Sheet.tsx";
import { Loading, Offline } from "../../components/States.tsx";
import { Btn, Note, TextField } from "../../components/ui.tsx";
import type { MemberPort } from "../../data/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useAsync } from "../../state/useAsync.ts";

export function FeedSheet({ port, onClose }: { port: MemberPort; onClose: () => void }) {
  const { t } = useI18n();
  const read = useAsync(() => port.feed(), [port]);
  const [fresh, setFresh] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const link = fresh ?? (read.status === "ready" ? read.value : null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link ?? "");
      setSaid(t("feed.copied"));
    } catch {
      setSaid(t("feed.copyByHand"));
    }
  };
  const reset = async () => {
    setBusy(true);
    try {
      setFresh(await port.resetFeed());
      setSaid(t("feed.wasReset"));
    } catch {
      setSaid(t("common.notSaved"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      title={t("feed.title")}
      onClose={onClose}
      foot={
        link === null ? null : (
          <>
            <Btn kind="primary" wide icon="copy" onClick={() => void copy()}>{t("feed.copy")}</Btn>
            <Btn kind="danger" wide icon="refresh-cw" busy={busy} onClick={() => void reset()}>{t("feed.reset")}</Btn>
          </>
        )
      }
    >
      <p className="sub">{t("feed.sub")}</p>
      {link === null ? read.status === "error" ? <Offline error={read.error} onRetry={read.reload} /> : <Loading /> : <TextField label={t("feed.link")} className="m" dir="ltr" readOnly value={link} onFocus={(e) => e.target.select()} />}
      <Note tone="t-warn" icon="triangle-alert">{t("feed.warn")}</Note>
      <p role="status" className="tiny">{said}</p>
    </Sheet>
  );
}
