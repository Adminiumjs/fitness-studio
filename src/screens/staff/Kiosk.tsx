/**
 * The tablet by the door. It reads a pass or takes a typed address, greets by first name, spot and time, and forgets after
 * ten seconds. Whoever it turns away is not named. It has no menu and no way to anything else: it stands on one door of
 * Adminium with a sign-in of its own, and is left by holding the studio's mark, which signs the tablet out.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { isFullName, RulesList, RulesWords } from "../../components/HouseRules.tsx";
import { Btn, Icon, Mono, TextField } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import type { Entry, Kiosk as Tablet } from "../../staff/desk.ts";
import { firstName } from "../../staff/facts.ts";
import { Ask, Busy } from "../../staff/parts.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { sayError, usePress, useRead } from "../../staff/read.ts";
import { useStaff } from "../../staff/state.ts";
import { useScanner } from "../../staff/useScanner.ts";

/** How long an answer stays up, how long the mark is held, and how often a tablet switched off looks again. */
const CLEARS_MS = 10_000;
const HOLD_MS = 2_500;
const LOOKS_MS = 20_000;

export default function Kiosk({ port }: { port: StaffPort }) {
  const { t, dir, locale } = useI18n();
  const f = useFormat();
  const theme = useStaff((s) => s.theme);
  const read = useRead(() => port.desk.kiosk(), [port]);
  const [leaving, setLeaving] = useState(false);
  const tablet = read.status === "ready" ? read.value : null;
  const [, tick] = useState(0);
  const { reload } = read;
  useEffect(() => {
    // The clock on the wall; and a tablet that is off, or out of reach, comes back by itself.
    const id = setInterval(() => { tick((n) => n + 1); if (tablet?.on !== true) reload(); }, LOOKS_MS);
    return () => clearInterval(id);
  }, [tablet?.on, reload]);
  const now = new Date(port.now()).toISOString();
  return (
    <div className="fs kiosk" data-side="staff" data-theme={theme} dir={dir} lang={locale}>
      <header className="k-head">
        <Mark onHeld={() => setLeaving(true)} />
        <b>{tablet?.studio ?? ""}</b>
        {tablet !== null ? <span className="chip t-n"><Icon name="map-pin" size={13} />{tablet.place}</span> : null}
        <span className="grow" />
        <Mono>{`${f.day(now)} · ${f.time(now)}`}</Mono>
      </header>
      <main className="k-main">
        {read.status === "loading" ? <Busy /> : tablet?.on === true ? <Door port={port} tablet={tablet} /> : (
          <>
            <Icon name="door-open" size={90} style={{ color: "var(--fg-muted)" }} />
            <h1>{t("kiosk.off")}</h1>
            <p className="k-sub">{read.status === "error" ? t("err.reach") : t("kiosk.offSub")}</p>
            {read.status === "waiting" ? <p className="tiny">{t("kiosk.waits")}</p> : null}
          </>
        )}
      </main>
      {leaving ? <Leave port={port} onStay={() => setLeaving(false)} /> : null}
    </div>
  );
}

/** Held for a few seconds, by a finger or a key, it offers the way out. Nothing on the screen says so. */
function Mark({ onHeld }: { onHeld: () => void }) {
  const { t } = useI18n();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stop = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };
  const start = () => {
    if (timer.current === null) timer.current = setTimeout(() => { stop(); onHeld(); }, HOLD_MS);
  };
  useEffect(() => stop, []);
  return (
    <button type="button" className="k-mark" aria-label={t("kiosk.mark")} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onContextMenu={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") start(); }} onKeyUp={stop} onBlur={stop}>
      <Icon name="sun" size={22} />
    </button>
  );
}
function Leave({ port, onStay }: { port: StaffPort; onStay: () => void }) {
  const { t } = useI18n();
  const p = usePress();
  return (
    <Ask title={t("kiosk.leave")} yes={t("kiosk.leaveDo")} no={t("kiosk.stay")} busy={p.busy} error={p.error} onNo={onStay} onYes={() => void p.press(() => port.desk.signOut()).then((ok) => { if (ok) onStay(); })}>
      <p>{t("kiosk.leaveSub")}</p>
    </Ask>
  );
}

type Shown = { is: "idle" } | { is: "answer"; entry: Entry } | { is: "sign"; booking: string; startsAt: string; spot: string | null; title: string } | { is: "trouble"; words: string };

function Door({ port, tablet }: { port: StaffPort; tablet: Tablet }) {
  const { t } = useI18n();
  const f = useFormat();
  const [shown, setShown] = useState<Shown>({ is: "idle" });
  const [email, setEmail] = useState("");
  const busy = useRef(false);
  const place = tablet.place;
  const idle = useCallback(() => { setShown({ is: "idle" }); setEmail(""); }, []);
  const look = async (text: string) => {
    if (busy.current || shown.is !== "idle" || text.trim() === "") return;
    busy.current = true;
    try {
      const entry = await port.desk.look(text, place);
      if (entry.ok) await port.desk.letIn(entry.booking);
      setShown(!entry.ok && entry.why === "rules" && entry.booking !== undefined && tablet.rules !== null && port.desk.open("sign") ? { is: "sign", booking: entry.booking, startsAt: entry.startsAt ?? "", spot: entry.spot ?? null, title: entry.title ?? "" } : { is: "answer", entry });
    } catch (error) {
      setShown({ is: "trouble", words: sayError(t, error) });
    } finally {
      busy.current = false;
      setEmail("");
    }
  };
  const camera = useScanner(shown.is === "idle", (text) => void look(text), "user");
  useEffect(() => {
    if (shown.is !== "answer" && shown.is !== "trouble") return;
    const id = setTimeout(idle, CLEARS_MS);
    return () => clearTimeout(id);
  }, [shown, idle]);

  if (shown.is === "sign") return <Sign port={port} tablet={tablet} at={shown} onDone={(entry) => (entry === null ? idle() : setShown({ is: "answer", entry }))} />;
  if (shown.is === "answer" || shown.is === "trouble") {
    const e = shown.is === "answer" ? shown.entry : null;
    return (
      <div className="k-answer" role="status" aria-live="assertive">
        {e?.ok === true ? (
          <>
            <Icon name="circle-check" size={96} style={{ color: "var(--pos)" }} />
            <h1 style={{ fontSize: 52 }}>{t("kiosk.welcome", { name: e.first })}</h1>
            <p className="k-big">{e.spot === null ? null : <><Mono>{e.spot}</Mono> · </>}<Mono>{f.time(e.startsAt)}</Mono> · {e.title}</p>
            <p className="k-sub">{e.room}{e.instructor === null ? null : <> · {t("s.with", { name: firstName(e.instructor) })}</>}</p>
          </>
        ) : (
          <>
            <Icon name="circle-alert" size={90} style={{ color: "var(--warn)" }} />
            <h1>{e === null ? t("kiosk.trouble") : e.why === "early" && e.at !== undefined ? t("kiosk.earlyAt", { time: f.time(e.at) }) : t(`kiosk.no.${e.why}`)}</h1>
            <p className="k-big">{t("kiosk.seeDesk")}</p>
          </>
        )}
        <p className="tiny">{t("kiosk.clears")}</p>
        <Btn onClick={idle}>{t("kiosk.next")}</Btn>
      </div>
    );
  }
  return (
    <>
      <div className="k-eye" data-on={camera.state === "on"}>
        <video ref={camera.video} aria-hidden="true" muted playsInline />
        {camera.state === "on" ? null : <Icon name="qr-code" size={60} />}
      </div>
      <h1>{t(camera.state === "on" || camera.state === "starting" ? "kiosk.scan" : "kiosk.typeOnly")}</h1>
      {camera.state === "on" || camera.state === "starting" ? <p className="k-sub">{t("kiosk.hold")}</p> : null}
      <form className="k-form" onSubmit={(e: FormEvent) => { e.preventDefault(); void look(email); }}>
        <label className="vh" htmlFor="k-email">{t("kiosk.email")}</label>
        <input id="k-email" className="in" type="email" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={t("kiosk.email")} value={email} onChange={(e) => setEmail(e.target.value)} />
        <Btn type="submit" kind="primary" icon="arrow-right">{t("roster.checkIn")}</Btn>
      </form>
      <p className="tiny">{t("kiosk.only", { place })}</p>
    </>
  );
}

function Sign({ port, tablet, at, onDone }: { port: StaffPort; tablet: Tablet; at: Extract<Shown, { is: "sign" }>; onDone: (entry: Entry | null) => void }): ReactNode {
  const { t } = useI18n();
  const f = useFormat();
  const p = usePress();
  const [name, setName] = useState("");
  const [short, setShort] = useState(false);
  const rules = tablet.rules!;
  // Nobody comes back to it: another person's rules never wait on the screen.
  useEffect(() => {
    const id = setTimeout(() => onDone(null), 90_000);
    return () => clearTimeout(id);
  }, [name, onDone]);
  const go = async (e: FormEvent) => {
    e.preventDefault();
    if (!isFullName(name)) return setShort(true);
    const ok = await p.press(async () => {
      await port.desk.signRules(at.booking, name.trim());
      await port.desk.letIn(at.booking);
    });
    if (ok) onDone({ ok: true, booking: at.booking, person: null, first: firstName(name), title: at.title, startsAt: at.startsAt, spot: at.spot, room: "", instructor: null, promoted: false, used: null, signed: true });
  };
  return (
    <form className="k-sign" onSubmit={(e) => void go(e)}>
      <h1 style={{ fontSize: 34 }}>{t("kiosk.rules")}</h1>
      <p className="k-sub">{rules.from === null ? t("kiosk.rulesVersion", { n: rules.version }) : t("kiosk.rulesFrom", { n: rules.version, day: f.date(rules.from) })} {t("kiosk.rulesOnly")}</p>
      <div className="card pad k-rules" tabIndex={0} role="group" aria-label={t("signed.title")}>
        <RulesList body={rules.body} />
        <RulesWords version={rules.version} />
      </div>
      <TextField label={t("rules.sign")} error={short ? t("rules.signFull") : undefined} autoComplete="off" value={name} onChange={(e) => { setName(e.target.value); setShort(false); }} />
      {p.error !== null ? <p className="err" role="alert">{sayError(t, p.error)}</p> : null}
      <div className="row wrap" style={{ justifyContent: "center" }}>
        <Btn onClick={() => onDone(null)}>{t("kiosk.notNow")}</Btn>
        <Btn type="submit" kind="primary" icon="check" busy={p.busy}>{t("no.signIn")}</Btn>
      </div>
    </form>
  );
}
