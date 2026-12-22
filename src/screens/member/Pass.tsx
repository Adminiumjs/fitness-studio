/**
 * The pass: the code the door reads, from an hour before a class until it ends. The picture holds the bare code and no
 * address, so a camera that isn't the studio's can do nothing with it. While it is open the screen is kept awake.
 */
import { useEffect, useState } from "react";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { Qr } from "../../components/Qr.tsx";
import { Loading, Nothing, Offline } from "../../components/States.tsx";
import { Chip, Mono, Note } from "../../components/ui.tsx";
import { firstOf } from "../../data/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { useApp } from "../../state/app.ts";
import { useAsync } from "../../state/useAsync.ts";
import { SignInFirst } from "./SignInFirst.tsx";

/** Keep the screen on while a pass is open; a browser that can't, doesn't. */
function useAwake(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    let lock: { release: () => Promise<void> } | null = null;
    let live = true;
    const ask = () => void (navigator as { wakeLock?: { request: (kind: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen").then((l) => { if (live) lock = l; else void l.release(); }, () => undefined);
    const back = () => { if (document.visibilityState === "visible") ask(); };
    ask();
    document.addEventListener("visibilitychange", back);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", back);
      void lock?.release().catch(() => undefined);
    };
  }, [on]);
}

export default function Pass({ port, studio, house }: MemberScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const { me, forId, mine } = useApp((s) => s);
  const [tick, setTick] = useState(0);
  const read = useAsync(async () => (me === null ? null : port.pass(forId)), [port, me?.id, forId, mine, tick]);
  const today = read.status === "ready" ? (read.value?.today ?? null) : null;
  useAwake(today?.code != null);
  // It appears and goes by itself: asked again when the next of its two moments has come.
  useEffect(() => {
    if (today === null) return;
    const next = [today.validFrom, today.validTo].map((x) => Date.parse(x) - port.now()).find((ms) => ms > 0);
    if (next === undefined || next > 86_400_000) return;
    const id = setTimeout(() => setTick((n) => n + 1), next + 500);
    return () => clearTimeout(id);
  }, [today, port]);
  if (me === null) return <SignInFirst title={t("nav.pass")} view="pass" />;
  const child = me.children.find((c) => c.id === forId);
  const title = child === undefined ? t("nav.pass") : t("pass.of", { name: firstOf(child.name) });
  const room = house.rooms.find((r) => r.id === today?.roomId)?.name;
  const place = house.locations.find((l) => l.id === today?.locationId)?.name ?? "";
  const next = read.status === "ready" ? read.value?.next : null;
  return (
    <>
      <h1 className="h1">{title}</h1>
      {read.status === "waiting" ? <Note>{rich("state.waiting", { contact: studio.email ?? studio.name })}</Note> : read.status === "error" ? <Offline error={read.error} onRetry={read.reload} /> : read.status !== "ready" ? <Loading /> : today === null ? (
        <>
          <Nothing title={t("pass.none")}>{t("pass.noneSub")}</Nothing>
          {next != null ? <p className="tiny">{rich("pass.next", { title: <span key="t">{next.title}</span>, when: f.when(next.validFrom) })}</p> : null}
        </>
      ) : today.code === null ? (
        <Note icon="clock">{rich("pass.soon", { title: <span key="t">{today.title}</span>, time: f.time(today.validFrom) })}</Note>
      ) : (
        <section className="card pad col" style={{ gap: 14, alignItems: "center", textAlign: "center", maxWidth: 420, width: "100%", margin: "0 auto" }}>
          <span className="eyebrow">{child === undefined ? t("pass.yours") : title}</span>
          <Qr text={today.code} label={t("pass.code")} />
          <b style={{ fontSize: 18, fontFamily: "var(--font-display)" }}>{today.title}</b>
          <p><Mono>{f.slot(today.startsAt, today.endsAt)}</Mono></p>
          <div className="row wrap" style={{ justifyContent: "center", gap: 6 }}>
            {today.spot !== null ? <Chip tone="t-acc">{rich("pass.spot", { spot: today.spot })}</Chip> : null}
            {room !== undefined ? <Chip icon="door-open">{room}</Chip> : null}
            <Chip icon="map-pin">{place}</Chip>
          </div>
          <Note icon="clock">{rich("pass.valid", { from: f.time(today.validFrom), to: f.time(today.validTo), place: <span key="p">{place}</span> })}</Note>
          <p className="tiny">{child === undefined ? t("pass.show") : t("pass.showFor", { name: firstOf(child.name) })}</p>
        </section>
      )}
    </>
  );
}
