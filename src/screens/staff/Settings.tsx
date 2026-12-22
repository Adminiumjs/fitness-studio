/** The studio's settings, on one page with a list to jump by. What is written is what changed, and a rule outside the law or outside sense is refused before it is. */
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Btn } from "../../components/ui.tsx";
import { str } from "../../data/rows.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { House } from "../../staff/facts.ts";
import { BEFORE_SETTINGS, houseOf } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Pending, Problem } from "../../staff/parts.tsx";
import type { StaffPort } from "../../staff/port.ts";
import type { Row } from "../../data/rows.ts";
import { usePress, useRead } from "../../staff/read.ts";
import { changed, goStaff, staff, tell } from "../../staff/state.ts";
import { useSettings } from "./settings/form.ts";
import { HouseRules } from "./settings/HouseRules.tsx";
import { BookingPart, FeePart, HandPart, LawPart, ListPart, LookPart, MarksPart, SignInPart, StudioPart } from "./settings/Sections.tsx";
import { Tablets } from "./settings/Tablets.tsx";

const PARTS = [["studio", "studioset.title"], ["booking", "bookset.title"], ["marks", "marks.title"], ["fee", "latefee.title"], ["list", "listset.title"], ["tablets", "tablets.title"], ["rules", "signed.title"], ["law", "lawset.title"], ["hand", "handset.title"], ["signin", "signset.title"], ["look", "lookset.title"]] as const;

const made = new WeakMap<StaffPort, Promise<unknown>>();
/** A new install has no row of settings yet: one is made, with Adminium's own defaults in it and no name. A row needs one column said. */
export async function settingsThere(port: StaffPort): Promise<House> {
  const house = await houseOf(port);
  if (house.settings["id"] !== undefined) return house;
  if (!made.has(port)) made.set(port, port.create("settings", { weeks_ahead: BEFORE_SETTINGS["weeks_ahead"] }).catch((e: unknown) => { made.delete(port); throw e; }));
  await made.get(port);
  changed();
  return houseOf(port);
}

/** Writes what changed to the studio's one row of settings, and keeps the frame's name for it in step. */
export async function saveSettings(port: StaffPort, house: House, patch: Row): Promise<void> {
  if (Object.keys(patch).length === 0) return;
  const row = await port.update("settings", String(house.settings["id"]), patch);
  staff.set({ studio: str(row["studio_name"]) ?? "" });
}

export default function Settings({ port }: ScreenProps) {
  const { t } = useI18n();
  const read = useRead(async () => ({ house: await settingsThere(port), devices: await port.rows("devices"), rules: await port.rows("house_rules"), waiting: (await port.rows("fees", { where: [{ column: "state", op: "eq", value: "waiting" }] })).length }), [port]);
  return (
    <Page title={t("staffnav.settings")} sub={t("settingspage.sub")} actions={<><Btn small icon="building-2" onClick={() => goStaff("places")}>{t("places.title")}</Btn><Btn small icon="rocket" onClick={() => goStaff("setup")}>{t("firstrun.title")}</Btn></>}>
      <Pending read={read} />
      {read.status === "ready" ? <Parts port={port} {...read.value} /> : null}
    </Page>
  );
}

function Parts({ port, house, devices, rules, waiting }: { port: StaffPort; house: House; devices: Row[]; rules: Row[]; waiting: number }) {
  const { t } = useI18n();
  const f = useSettings(house);
  const p = usePress();
  const dirty = Object.keys(f.changed).length > 0;
  const save = () => p.press(() => saveSettings(port, house, f.changed)).then((ok) => { if (ok) tell(t("s.saved")); });
  return (
    <div className="s-settings">
      <nav className="s-jump" aria-label={t("settingspage.parts")}>
        {PARTS.map(([id, label]) => <a key={id} href={`#set-${id}`} onClick={(e) => { e.preventDefault(); const at = document.getElementById(`set-${id}`); at?.scrollIntoView({ block: "start" }); at?.querySelector<HTMLElement>("input, select, button, textarea")?.focus({ preventScroll: true }); }}>{t(label)}</a>)}
      </nav>
      <div className="col" style={{ gap: 16, minWidth: 0 }}>
        <StudioPart f={f} />
        <BookingPart f={f} />
        <MarksPart f={f} />
        <FeePart f={f} waiting={waiting} />
        <ListPart f={f} />
        <Tablets port={port} house={house} devices={devices} on={f.on.kiosk_on} onSwitch={(kiosk_on) => f.flip({ kiosk_on })} />
        <HouseRules port={port} rules={rules} settings={house.settings} />
        <LawPart f={f} settings={house.settings} />
        <HandPart f={f} />
        <SignInPart f={f} />
        <LookPart f={f} />
        <div className="s-savebar" data-dirty={dirty ? "" : undefined}>
          <Problem error={p.error} />
          <span className="tiny grow" role="status">{!f.good ? t("settingspage.fix") : dirty ? t("settingspage.unsaved") : t("settingspage.clean")}</span>
          <Btn kind="quiet" disabled={!dirty} onClick={f.reset}>{t("settingspage.discard")}</Btn>
          <Btn kind="primary" busy={p.busy} disabled={!dirty || !f.good} onClick={() => void save()}>{t("settingspage.save")}</Btn>
        </div>
      </div>
    </div>
  );
}
