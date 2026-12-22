/** The honest states, drawn once: what is the matter, until when, and what to do about it. Dates are set as figures. */
import type { ReactNode } from "react";

import { isBusy } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import type { IconName } from "./icons.ts";
import { Btn, Icon, type Tone } from "./ui.tsx";

export function State({ tone, icon, title, children, action }: { tone: Tone; icon: IconName; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className={`note ${tone}`} role="status">
      <Icon name={icon} size={18} />
      <div className="grow">
        <b>{title}</b>
        {children !== undefined && children !== null ? <div>{children}</div> : null}
        {action !== undefined && action !== null ? <div style={{ marginTop: 8 }}>{action}</div> : null}
      </div>
    </div>
  );
}

/** Nothing came back, and why as far as the page knows: the line, or a studio that asks for a minute. */
export const Offline = ({ onRetry, error }: { onRetry: () => void; error: unknown }) => {
  const { t } = useI18n();
  const busy = isBusy(error);
  return (
    <State
      tone="t-warn"
      icon={busy ? "hourglass" : "wifi-off"}
      title={t(busy ? "state.busy" : "state.offline")}
      action={
        <Btn small icon="refresh-cw" onClick={onRetry}>
          {t("common.tryAgain")}
        </Btn>
      }
    >
      {t(busy ? "state.busySub" : "state.offlineSub")}
    </State>
  );
};
export const Nothing = ({ title, children, action, icon = "inbox" }: { title: ReactNode; children?: ReactNode; action?: ReactNode; icon?: IconName }) => (
  <State tone="t-n" icon={icon} title={title} action={action}>
    {children}
  </State>
);
export function Loading() {
  const { t } = useI18n();
  return (
    <div className="row" role="status" style={{ justifyContent: "center", padding: 40, color: "var(--fg-muted)" }}>
      <Icon name="loader-circle" size={22} className="spin" />
      <span>{t("common.loading")}</span>
    </div>
  );
}
