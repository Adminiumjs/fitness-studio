/** The questions people ask a studio, answered with the studio's own numbers. */
import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { hrefOf } from "../../app/address.ts";
import { Go, Icon } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { go } from "../../state/app.ts";

export default function Help({ studio }: MemberScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const list = [
    { q: t("help.list"), a: rich("help.listA") },
    { q: t("help.free"), a: rich("help.freeA", { hours: String(studio.cancelHours) }) },
    { q: t("help.marks"), a: rich("help.marksA", { count: String(studio.strikes.count), days: String(studio.strikes.days), block: String(studio.strikes.blockDays) }) },
    ...(studio.fee === null ? [] : [{ q: t("help.fee"), a: rich("help.feeA", { amount: f.money(studio.fee) }) }]),
    { q: t("help.child"), a: rich("help.childA", { age: String(studio.consentAge) }) },
    { q: t("help.leave"), a: rich("help.leaveA", { link: <Go key="l" href={hrefOf("cancel")} onGo={() => go("cancel")}>{t("legal.cancel")}</Go> }) },
    { q: t("help.mails"), a: t("help.mailsA") },
  ];
  return (
    <div className="narrow col">
      <h1 className="h1">{t("help.title")}</h1>
      <div>
        {list.map(({ q, a }) => (
          <details key={q} className="ask">
            <summary>
              <span className="grow">{q}</span>
              <Icon name="chevron-down" />
            </summary>
            <p className="sub">{a}</p>
          </details>
        ))}
      </div>
      {studio.email !== null ? <p className="tiny">{rich("help.write", { email: <a key="e" className="m" href={`mailto:${studio.email}`}>{studio.email}</a> })}</p> : null}
    </div>
  );
}
