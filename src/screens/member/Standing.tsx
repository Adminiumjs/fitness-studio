/** What stops or changes booking for the person looking, said once at the top: a block, a debt, a pause, a later start. */
import type { MemberPort } from "../../data/port.ts";
import { State } from "../../components/States.tsx";
import { Btn } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { go, useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";

export function Standing({ port }: { port: MemberPort }) {
  const { rich, t } = useI18n();
  const f = useFormat();
  const { me, studio } = useApp((s) => s);
  const wallet = useAsync(async () => (me === null ? null : port.wallet()), [port, me]);
  if (me === null || studio === null) return null;
  const held = wallet.status === "ready" ? wallet.value : null;
  const owed = held?.owed[0];
  const paused = held?.memberships.find((m) => m.state === "paused" && m.forName === null && m.pause !== null);
  const later = held?.memberships.find((m) => m.state === "scheduled" && m.forName === null && m.startsOn !== null);
  return (
    <>
      {me.blockedUntil !== null ? (
        <State tone="t-danger" icon="ban" title={rich("state.blocked", { day: f.day(me.blockedUntil) })}>
          {t("state.blockedSub", { n: studio.strikes.count, days: studio.strikes.days })}
        </State>
      ) : null}
      {owed !== undefined ? (
        <State tone="t-danger" icon="circle-alert" title={rich("state.owes", { amount: f.money(owed.total) })} action={<Btn small kind="primary" onClick={() => go("membership")}>{t("state.owesDo")}</Btn>} />
      ) : null}
      {paused?.pause != null ? (
        <State tone="t-n" icon="circle-pause" title={rich("state.paused", { day: f.day(paused.pause.until) })}>
          {t("state.pausedSub", { plan: paused.plan })}
        </State>
      ) : null}
      {later?.startsOn != null ? (
        <State tone="t-info" icon="calendar-check" title={rich("state.starts", { day: f.day(later.startsOn) })}>
          {rich("state.startsSub", { plan: <b key="p">{later.plan}</b>, day: f.day(later.startsOn) })}
        </State>
      ) : null}
    </>
  );
}
