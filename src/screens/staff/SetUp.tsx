/**
 * The first set-up, in nine steps: who the studio is, where it teaches, what it teaches and sells, how it is paid, how people book, the tablets,
 * the made-up studio to try things with, the owner's own second factor, and what is left before members come. Any step
 * can be left and come back to; each writes the same rows the settings do.
 */
import { useState, type ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { classIcon } from "../../components/icons.ts";
import { Btn, Chip, Icon, IconBtn, Mono, Note } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { placesOf, setting } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Ask, Done, Facts, Item, Panel, Pending, Problem } from "../../staff/parts.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { usePress, useRead } from "../../staff/read.ts";
import { goStaff, staff, tell } from "../../staff/state.ts";
import { APP_KEY } from "../../surface-nav.ts";
import { setupOf, type Setup } from "./Places.tsx";
import { KindSheet } from "./places/KindSheet.tsx";
import { LocationSheet } from "./places/LocationSheet.tsx";
import { RoomSheet } from "./places/RoomSheet.tsx";
import { shelfOf } from "./Prices.tsx";
import { DropInSheet } from "./prices/DropInSheet.tsx";
import { PackSheet } from "./prices/PackSheet.tsx";
import { PlanSheet } from "./prices/PlanSheet.tsx";
import { saveSettings, settingsThere } from "./Settings.tsx";
import { useSettings, type Text } from "./settings/form.ts";
import { LawPart, StudioPart } from "./settings/Sections.tsx";
import { Tablets } from "./settings/Tablets.tsx";
import { dayName } from "./Timetable.tsx";

const STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
type Step = (typeof STEPS)[number];
// Each step keeps the name its words were given, wherever it stands: an owner may have changed them.
const NAMES: Record<Step, MessageKey> = { 1: "firstrun.step1", 2: "firstrun.step2", 3: "firstrun.shop", 4: "firstrun.step3", 5: "firstrun.step4", 6: "firstrun.step5", 7: "firstrun.step6", 8: "firstrun.step7", 9: "firstrun.step8" };
const SERVICES = [["stripe", "Stripe"], ["paypal", "PayPal"], ["gocardless", "GoCardless"], ["square", "Square"]] as const;

interface World { d: Setup; payments: { on: boolean; online: boolean; services: string[] }; sample: boolean }
/** What is still missing before members come; nothing of it is made up. */
export function missingOf(port: StaffPort, w: World): { key: "name" | "place" | "pay" | "sample" | "factor"; ok: boolean; must: boolean; step: Step }[] {
  const rooms = [...w.d.house.rooms.values()].filter((r) => yes(r["active"]));
  return [
    { key: "name", ok: str(w.d.house.settings["studio_name"]) !== null, must: true, step: 1 },
    { key: "place", ok: rooms.length > 0, must: true, step: 2 },
    { key: "pay", ok: w.payments.on && w.payments.services.length > 0, must: false, step: 4 },
    { key: "sample", ok: !w.sample, must: true, step: 7 },
    { key: "factor", ok: !port.me().secondFactorNeeded, must: true, step: 8 },
  ];
}

export default function SetUp({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const step = (STEPS.find((s) => String(s) === rest) ?? 1) as Step;
  const read = useRead(async (): Promise<World> => {
    await settingsThere(port);
    const [d, payments, sample] = await Promise.all([setupOf(port), port.desk.payments(), port.desk.sample()]); 
    return { d, payments, sample: sample.loaded };
  }, [port]);
  return (
    <Page title={t("firstrun.title")} sub={t("firstrun.sub")}>
      <ol className="row wrap" style={{ gap: 6 }} aria-label={t("firstrun.steps")}>
        {STEPS.map((s) => <li key={s}><Btn small kind={s === step ? undefined : "quiet"} aria-current={s === step ? "step" : undefined} onClick={() => goStaff("setup", String(s))}><Mono>{s}</Mono> {t(NAMES[s])}</Btn></li>)}
      </ol>
      <Pending read={read} />
      {read.status === "ready" ? <Steps key={step} port={port} w={read.value} step={step} /> : null}
    </Page>
  );
}

const FIRST: readonly Text[] = ["studio_name", "legal_name", "address", "country", "email", "phone", "currency", "vat_rate", "legal_profile", "consent_age"];

function Steps({ port, w, step }: { port: StaffPort; w: World; step: Step }) {
  const { t } = useI18n();
  const f = useSettings(w.d.house);
  const p = usePress();
  const own = step === 1 || step === 6;
  // A step is held up by its own fields alone: what is wrong on another one is said there.
  const good = step !== 1 || FIRST.every((c) => f.wrong[c] === undefined);
  const next = async () => {
    if (own && !(await p.press(() => saveSettings(port, w.d.house, f.changed)))) return;
    goStaff("setup", String(step + 1));
  };
  return (
    <div className="col" style={{ gap: 16, maxWidth: 820 }}>
      {step === 1 ? <><StudioPart f={f} first /><LawPart f={f} /></>
        : step === 2 ? <Locations port={port} d={w.d} />
          : step === 3 ? <Shop port={port} d={w.d} />
            : step === 4 ? <Payments w={w} />
              : step === 5 ? <Booking d={w.d} />
                : step === 6 ? <Tablets port={port} house={w.d.house} devices={w.d.devices} on={f.on.kiosk_on} onSwitch={(kiosk_on) => f.flip({ kiosk_on })} />
                  : step === 7 ? <Sample port={port} loaded={w.sample} />
                    : step === 8 ? <Factor needed={port.me().secondFactorNeeded} />
                      : <Ready port={port} w={w} />}
      <Problem error={p.error} />
      <div className="row" style={{ justifyContent: "flex-end" }}>
        {step > 1 ? <Btn kind="quiet" onClick={() => goStaff("setup", String(step - 1))}>{t("s.back")}</Btn> : null}
        <Btn kind="quiet" onClick={() => goStaff("today")}>{t("firstrun.later")}</Btn>
        {step < 9 ? <Btn kind="primary" busy={p.busy} disabled={!good} onClick={() => void next()}>{t("firstrun.next")}</Btn> : null}
      </div>
    </div>
  );
}

function Locations({ port, d }: { port: StaffPort; d: Setup }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<"location" | "room" | null>(null);
  const places = [...d.house.places.values()];
  const close = () => { setOpen(null); void placesOf(port).then((now) => staff.set({ places: now })); };
  return (
    <Panel title={t("firstrun.step2")} right={<><Btn small icon="plus" onClick={() => setOpen("location")}>{t("location.add")}</Btn>{places.length > 0 ? <Btn small icon="plus" onClick={() => setOpen("room")}>{t("room.add")}</Btn> : null}</>}>
      {places.length === 0 ? <p className="sub">{t("firstrun.noPlace")}</p> : (
        <ul>
          {places.map((l) => (
            <Item key={String(l["id"])} icon="map-pin" title={<bdi>{str(l["name"])}</bdi>} sub={<bdi>{str(l["address"])}</bdi>}>
              <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                {[...d.house.rooms.values()].filter((r) => r["location_id"] === l["id"]).map((r) => <Chip key={String(r["id"])}><bdi>{str(r["name"])}</bdi> · {t("firstrun.places", { n: num(r["places"]) ?? 0 })}</Chip>)}
              </div>
            </Item>
          ))}
        </ul>
      )}
      <p className="tiny">{t("firstrun.placesLater")}</p>
      <div><Btn small onClick={() => goStaff("places")}>{t("places.title")}</Btn></div>
      {open === "location" ? <LocationSheet port={port} house={d.house} location={null} onClose={close} /> : null}
      {open === "room" ? <RoomSheet port={port} d={d} room={null} onClose={close} /> : null}
    </Panel>
  );
}

/** What is taught and sold, in the order one needs the other: a class is given its price, a pack its classes. */
function Shop({ port, d }: { port: StaffPort; d: Setup }) {
  const { t } = useI18n();
  const f = useFormat();
  const read = useRead(() => shelfOf(port), [port]);
  const [open, setOpen] = useState<{ what: "drop" | "kind" | "pack" | "plan"; row: Row | null } | null>(null);
  const close = () => setOpen(null);
  if (read.status !== "ready") return <Panel title={t("firstrun.shop")}><Pending read={read} /></Panel>;
  const shelf = read.value;
  const lists = [
    { what: "drop", title: t("dropin.title"), add: t("dropin.add"), none: t("dropin.none"), icon: "tag", rows: shelf.drops },
    { what: "kind", title: t("places.kinds"), add: t("kind.add"), none: t("kind.none"), icon: "dumbbell", rows: [...d.house.types.values()] },
    { what: "pack", title: t("packs.title"), add: t("pack.add"), none: t("pack.none"), icon: "ticket", rows: shelf.packs },
    { what: "plan", title: t("mship.title"), add: t("plan.add"), none: t("plan.none"), icon: "repeat", rows: shelf.plans },
  ] as const;
  return (
    <>
      <p className="sub">{t("firstrun.shopSub")}</p>
      {lists.map((l) => (
        <Panel key={l.what} title={l.title} right={<Btn small icon="plus" onClick={() => setOpen({ what: l.what, row: null })}>{l.add}</Btn>}>
          {l.what === "pack" && !port.addOns().includes("offers") ? <Note tone="t-warn" icon="circle-alert">{t("pack.needsOffers")}</Note> : null}
          {l.rows.length === 0 ? <p className="sub">{l.none}</p> : (
            <ul>{l.rows.map((r) => { const name = str(r["name"]) ?? ""; const price = num(r["price"]); return <Item key={String(r["id"])} icon={l.what === "kind" ? classIcon(str(r["icon"])) : l.icon} title={<bdi>{name}</bdi>} sub={price === null ? undefined : <Mono>{f.money(price)}</Mono>} action={<IconBtn small kind="quiet" icon="pencil" label={t("s.edit", { name })} onClick={() => setOpen({ what: l.what, row: r })} />} />; })}</ul>
          )}
        </Panel>
      ))}
      {open?.what === "drop" ? <DropInSheet port={port} d={shelf} drop={open.row} onClose={close} /> : null}
      {open?.what === "kind" ? <KindSheet port={port} d={d} kind={open.row} onClose={close} /> : null}
      {open?.what === "pack" ? <PackSheet port={port} d={shelf} pack={open.row} onClose={close} /> : null}
      {open?.what === "plan" ? <PlanSheet port={port} d={shelf} plan={open.row} onClose={close} /> : null}
    </>
  );
}

const Out = ({ to, children }: { to: string; children: ReactNode }) => <a className="btn btn-sm" href={to} target="_top"><Icon name="external-link" size={16} />{children}</a>;

function Payments({ w }: { w: World }) {
  const { t } = useI18n();
  const studio = str(w.d.house.settings["studio_name"]) ?? "";
  return (
    <Panel title={t("firstrun.step3")}>
      <p className="sub">{t("firstrun.paySub", { studio: studio === "" ? t("firstrun.theStudio") : studio })}</p>
      <ul>{SERVICES.map(([key, name]) => { const has = w.payments.services.includes(key); return <Item key={key} icon="credit-card" title={name} action={has ? <Done>{t("firstrun.connected")}</Done> : <Chip>{t("firstrun.notConnected")}</Chip>} />; })}</ul>
      {w.payments.on ? null : <Note tone="t-warn" icon="circle-alert">{t("firstrun.payOff")}</Note>}
      <p className="tiny">{t("firstrun.payWhere")}</p>
      <div><Out to="/studio/payments">{t("firstrun.payOpen")}</Out></div>
    </Panel>
  );
}

function Booking({ d }: { d: Setup }) {
  const { t, rich, locale } = useI18n();
  const s = d.house.settings;
  const n = (c: string) => setting(d.house, c);
  const clock = (c: string) => (str(s[c]) ?? "").slice(0, 5);
  return (
    <Panel title={t("firstrun.step4")}>
      <Facts rows={[
        [t("bookset.opens"), s["opening"] === "weekly"
          ? rich(n("members_earlier_hours") > 0 ? "firstrun.weekly" : "week.opensWeeklyAll", { day: <span>{dayName(locale, str(s["release_day"]) ?? "sun")}</span>, time: clock("release_time") || "–", n: n("members_earlier_hours") })
          : n("members_earlier_hours") > 0 ? rich("firstrun.rolling", { days: n("open_days"), n: n("members_earlier_hours") }) : rich("week.opensRolling", { n: n("open_days") })],
        [t("firstrun.made"), rich("firstrun.weeks", { n: n("weeks_ahead") })], [t("s.freeUntil"), rich("firstrun.hours", { n: n("cancel_hours") })], [t("listset.title"), rich("firstrun.list", { hours: n("list_cutoff_hours"), minutes: n("claim_minutes") })],
        [t("firstrun.quiet"), clock("quiet_from") === "" ? t("s.off") : <Mono key="q">{`${clock("quiet_from")}–${clock("quiet_to")}`}</Mono>], [t("booking.no_show"), rich("firstrun.minutes", { n: n("no_show_minutes") })],
        [t("marks.title"), t("marks.rule", { n: n("strikes_count"), days: n("strikes_days"), off: n("strikes_block_days") })], [t("latefee.title"), t(yes(s["fee_on"]) ? "s.on" : "firstrun.feeOff")],
      ]} />
      <div><Btn small icon="settings" onClick={() => goStaff("settings")}>{t("firstrun.change")}</Btn></div>
    </Panel>
  );
}

function Sample({ port, loaded }: { port: StaffPort; loaded: boolean }) {
  const { t } = useI18n();
  const p = usePress();
  const [asking, setAsking] = useState(false);
  const put = (on: boolean) => p.press(() => port.desk.setSample(on)).then(async (ok) => { if (!ok) return; setAsking(false); staff.set({ places: await placesOf(port) }); tell(t(on ? "firstrun.sampleIn" : "firstrun.sampleGone")); });
  return (
    <Panel title={t("firstrun.step6")} right={<Chip tone={loaded ? "t-warn" : "t-n"}>{t(loaded ? "firstrun.isIn" : "firstrun.isOut")}</Chip>}>
      <p className="sub">{t("firstrun.sampleSub")}</p>
      <div>{loaded ? <Btn icon="trash-2" onClick={() => setAsking(true)}>{t("firstrun.sampleRemove")}</Btn> : <Btn kind="primary" busy={p.busy} onClick={() => void put(true)}>{t("firstrun.sampleAdd")}</Btn>}</div>
      <p className="tiny">{t("firstrun.sampleMail")}</p>
      <Problem error={asking ? null : p.error} />
      {asking ? <Ask danger title={t("firstrun.sampleAsk")} yes={t("firstrun.sampleRemove")} no={t("firstrun.sampleKeep")} busy={p.busy} error={p.error} onNo={() => setAsking(false)} onYes={() => void put(false)}><p>{t("firstrun.sampleGoes")}</p></Ask> : null}
    </Panel>
  );
}

function Factor({ needed }: { needed: boolean }) {
  const { t } = useI18n();
  return (
    <Panel title={t("firstrun.step7")}>
      {needed ? <Note tone="t-warn" icon="shield-check">{t("firstrun.factorSub")}</Note> : <Done>{t("firstrun.factorOn")}</Done>}
      {needed ? <div><Out to="/account/security">{t("staff.secondFactorDo")}</Out></div> : null}
      <p className="tiny">{t("firstrun.factorTeam")}</p>
    </Panel>
  );
}

function Ready({ port, w }: { port: StaffPort; w: World }) {
  const { t } = useI18n();
  const f = useFormat();
  const list = missingOf(port, w);
  const stops = list.filter((x) => x.must && !x.ok);
  return (
    <Panel title={t("firstrun.step8")}>
      {w.sample ? <Note tone="t-danger" icon="ban">{t("firstrun.sampleFirst")}</Note> : stops.length > 0 ? <Note tone="t-warn" icon="circle-alert">{t("firstrun.stillOpen")}</Note> : <Note tone="t-pos" icon="circle-check">{t("firstrun.ready")}</Note>}
      <ul>{list.map((x) => <Item key={x.key} icon={x.ok ? "circle-check" : "circle-alert"} tone={x.ok ? "var(--pos)" : x.must ? "var(--danger)" : "var(--warn)"} title={t(`firstrun.need.${x.key}`)} sub={x.ok ? t(x.key === "factor" ? "firstrun.factorOn" : "firstrun.ok") : x.must ? t("firstrun.open") : t("firstrun.payLater")} action={x.ok ? undefined : <Btn small onClick={() => goStaff("setup", String(x.step))}>{t("s.open")}</Btn>} />)}</ul>
      {stops.length === 0 ? <div className="row wrap"><Out to={`/studio/apps/${APP_KEY}`}>{t("firstrun.openApp")}</Out><span className="tiny grow">{t("firstrun.openAppSub")}</span></div> : null}
      <p className="tiny">{t("studioset.one", { zone: f.zone })}</p>
    </Panel>
  );
}
