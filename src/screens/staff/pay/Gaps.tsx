/**
 * Who teaches for pay and is missing in Earnings, and the settled classes that have no pay line for it: shown to the owner
 * until each is a payee there and their lines are written, or their classes are said to be paid another way.
 */
import { useState } from "react";

import { Btn, Chip, Mono } from "../../../components/ui.tsx";
import { str, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { firstName } from "../../../staff/facts.ts";
import { Ask, Panel, Problem } from "../../../staff/parts.tsx";
import { dueOf, paidElsewhere, writeGap, type PayGap } from "../../../staff/pay.ts";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";

const nameOf = (g: PayGap) => str(g.teacher["name"]) ?? "";

export function Gaps({ port, gaps, onPay }: { port: StaffPort; gaps: readonly PayGap[]; onPay: (teacher: Row) => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  const [aside, setAside] = useState<PayGap | null>(null);
  if (gaps.length === 0) return null;
  const write = (g: PayGap) => p.press(async () => {
    const n = await writeGap(port, g, g.payee!);
    tell(n === 0 ? t("s.saved") : t("gaps.wrote", { n }));
  });
  return (
    <Panel title={t("gaps.title")} right={<Chip tone="t-warn" icon="triangle-alert">{gaps.length}</Chip>}>
      <p className="sub">{rich("gaps.sub")}</p>
      <ul>
        {gaps.map((g) => {
          const [id, name, open] = [String(g.teacher["id"]), nameOf(g), [...g.classes, ...g.stuck]];
          return (
            <li key={id} className="s-line wrap">
              <span className="grow">
                <b><bdi>{name}</bdi></b>
                <span className="tiny" style={{ display: "block" }}>{g.payee === null ? t("gaps.none") : <>{t("gaps.found")} <Mono>{g.payee.code}</Mono></>}</span>
                {open.length > 0 ? <span className="tiny" style={{ display: "block" }}>{rich("gaps.waiting", { n: open.length, amount: f.money(dueOf(g)) })}</span> : null}
                {g.stuck.length > 0 ? <span className="tiny" style={{ display: "block" }}>{t("gaps.stuck", { n: g.stuck.length })}</span> : null}
              </span>
              <span className="row wrap" style={{ gap: 6 }}>
                {g.payee === null ? <Btn small onClick={() => onPay(g.teacher)} aria-label={t("gaps.chooseFor", { name })}>{t("gaps.choose")}</Btn>
                  : g.classes.length > 0 || !g.linked ? <Btn small kind="primary" busy={p.busy} onClick={() => void write(g)}>{g.classes.length === 0 ? t("gaps.link", { name: firstName(name) }) : t("gaps.write", { n: g.classes.length })}</Btn> : null}
                {open.length > 0 ? <Btn small kind="quiet" onClick={() => setAside(g)} aria-label={t("gaps.elsewhereFor", { name })}>{t("gaps.elsewhere")}</Btn> : null}
              </span>
            </li>
          );
        })}
      </ul>
      <Problem error={p.error} />
      {aside !== null ? (
        <Ask title={t("gaps.askElsewhere", { name: nameOf(aside) })} yes={t("gaps.elsewhere")} no={t("s.cancel")} busy={p.busy} error={p.error} onNo={() => setAside(null)}
          onYes={() => void p.press(() => paidElsewhere(port, [...aside.classes, ...aside.stuck])).then((ok) => { if (ok) { tell(t("s.saved")); setAside(null); } })}>
          <p>{rich("gaps.askElsewhereSub", { n: aside.classes.length + aside.stuck.length, amount: f.money(dueOf(aside)) })}</p>
        </Ask>
      ) : null}
    </Panel>
  );
}
