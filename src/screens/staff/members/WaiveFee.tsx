/** Let a flat fee go before its pay link is sent. The mark stays: a fee waived is not a class excused. */
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Ask } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";

export interface FeeView { id: string; person: string; name: string; title: string; at: string; amount: number; until: string }

export function WaiveFee({ port, fee, onClose }: { port: StaffPort; fee: FeeView; onClose: (done: boolean) => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  return (
    <Ask title={t("waive.title")} yes={t("waive.yes")} no={t("s.back")} busy={p.busy} error={p.error} onNo={() => onClose(false)} onYes={() => void p.press(async () => { await port.update("fees", fee.id, { state: "waived" }); }).then((ok) => { if (ok) onClose(true); })}>
      <p>{rich("waive.what", { name: <bdi>{fee.name}</bdi>, title: <bdi>{fee.title}</bdi>, when: f.when(fee.at), amount: f.money(fee.amount) })}</p>
      <p className="sub">{t("waive.sub")}</p>
      <p className="tiny">{rich("needs.waiveUntil", { when: f.when(fee.until) })}</p>
    </Ask>
  );
}
