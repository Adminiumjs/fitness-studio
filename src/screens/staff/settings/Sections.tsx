/** The parts of the studio's settings: each is a card on the settings page, and some are steps of the first set-up. */
import type { ReactNode } from "react";

import { Check, Icon, Note, Radio, TextField } from "../../../components/ui.tsx";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Choices, Pair, Panel, Select, Switch } from "../../../staff/parts.tsx";
import { Drafts } from "./Drafts.tsx";
import type { Row } from "../../../data/rows.ts";
import { amountOf } from "../prices/PlanSheet.tsx";
import { APP_KEY } from "../../../surface-nav.ts";
import { DAYS, dayName } from "../Timetable.tsx";
import { CONSENT_AGE, WHOLE, type SettingsForm, type Text, type Whole } from "./form.ts";


type P = { f: SettingsForm };
const Words = ({ f, name, label, hint, type = "text", max, mono = false }: P & { name: Text; label: ReactNode; hint?: ReactNode; type?: string; max?: number; mono?: boolean }) => (
  <TextField label={label} hint={hint} type={type} className={mono ? "m" : undefined} maxLength={max} value={f.text[name]} error={f.wrong[name]} autoComplete="off" onChange={(e) => f.set({ [name]: e.target.value })} />
);
const Num = ({ f, name, label, hint }: P & { name: Whole; label: ReactNode; hint?: ReactNode }) => (
  <TextField label={label} hint={hint} type="number" inputMode="numeric" className="m" min={WHOLE[name][0]} max={WHOLE[name][1]} value={f.text[name]} error={f.wrong[name]} onChange={(e) => f.set({ [name]: e.target.value })} />
);

export function StudioPart({ f, first = false }: P & { first?: boolean }) {
  const { t } = useI18n();
  const { zone } = useFormat();
  return (
    <Panel title={t("studioset.title")} id="set-studio">
      <Pair>
        <Words f={f} name="studio_name" label={t("s.name")} max={80} />
        <Words f={f} name="legal_name" label={t("studioset.legalName")} hint={t("studioset.legalNameHint")} max={140} />
        <Words f={f} name="address" label={t("location.address")} max={200} />
        <Words f={f} name="country" label={t("studioset.country")} hint={t("studioset.countryHint")} max={2} mono />
        <Words f={f} name="email" label={t("location.email")} type="email" max={254} />
        <Words f={f} name="phone" label={t("location.phone")} type="tel" max={32} mono />
        <Words f={f} name="currency" label={t("studioset.currency")} hint={first ? undefined : t("studioset.currencyHint")} max={3} mono />
        <Words f={f} name="vat_rate" label={t("studioset.vat")} hint={t("studioset.vatHint")} mono />
      </Pair>
      {first ? null : <Words f={f} name="tagline" label={t("studioset.tagline")} hint={t("studioset.taglineHint")} max={120} />}
      {first ? null : <Words f={f} name="announcement" label={t("studioset.announcement")} hint={t("studioset.announcementHint")} max={140} />}
      <Note tone="t-n" icon="info">{t("studioset.one", { zone })}</Note>
    </Panel>
  );
}

/** What no app can do for a studio, in the app's own repository. */
const DUTIES = "https://github.com/Adminiumjs/fitness-studio/blob/main/docs/studio-duties";
const PROFILES = ["de", "uk", "us", "other"] as const;
/** What a lawyer or a tax adviser looks at: Adminium lists the points, and keeps who checked which. */
function Points() {
  const { t } = useI18n();
  return (
    <section className="col" style={{ gap: 10 }} aria-labelledby="points-title">
      <h3 className="lbl" id="points-title">{t("points.title")}</h3>
      <Note tone="t-warn" icon="triangle-alert">{t("points.sub")}</Note>
      <div><a className="btn btn-sm" href={`/studio/points?app=${APP_KEY}`} target="_top"><Icon name="external-link" size={16} />{t("points.open")}</a></div>
    </section>
  );
}

export function LawPart({ f, settings }: P & { settings?: Row }) {
  const { t, locale } = useI18n();
  return (
    <Panel title={t("lawset.title")} id="set-law">
      <Choices legend={t("lawset.where")}>
        {PROFILES.map((p) => <Radio key={p} name="profile" checked={f.text.legal_profile === p} onChange={() => f.set({ legal_profile: p, consent_age: CONSENT_AGE[p]! })} label={t(`lawset.${p}`)} sub={t(`lawset.${p}Sub`)} />)}
      </Choices>
      <Pair><Num f={f} name="consent_age" label={t("lawset.age")} hint={t("lawset.ageHint")} /></Pair>
      {f.text.legal_profile === "uk" ? <Note tone="t-warn" icon="triangle-alert">{t("lawset.ukSwitch")}</Note> : null}
      <p className="tiny">
        {t("lawset.lawyer")}{" "}
        <a href={`${DUTIES}${locale.startsWith("de") ? ".de" : ""}.md`} target="_blank" rel="noopener noreferrer">{t("lawset.duties")}</a>
      </p>
      {settings === undefined ? null : <><Drafts profile={f.text.legal_profile} settings={settings} /><Points /></>}
    </Panel>
  );
}

export function BookingPart({ f }: P) {
  const { t, locale } = useI18n();
  return (
    <Panel title={t("bookset.title")} id="set-booking">
      <Choices legend={t("bookset.opens")}>
        <Radio name="opening" checked={f.text.opening === "rolling"} onChange={() => f.set({ opening: "rolling" })} label={t("bookset.rolling")} sub={t("bookset.rollingSub")} />
        <Radio name="opening" checked={f.text.opening === "weekly"} onChange={() => f.set({ opening: "weekly" })} label={t("bookset.weekly")} sub={t("bookset.weeklySub")} />
      </Choices>
      <Pair>
        {f.text.opening === "weekly" ? (
          <>
            <Select label={t("bookset.day")} value={f.text.release_day} options={DAYS.map((d) => ({ value: d, label: dayName(locale, d) }))} onChange={(release_day) => f.set({ release_day })} />
            <Words f={f} name="release_time" label={t("bookset.time")} type="time" mono />
          </>
        ) : <Num f={f} name="open_days" label={t("bookset.days")} />}
        <Num f={f} name="members_earlier_hours" label={t("bookset.earlier")} hint={t("bookset.earlierHint")} />
        <Num f={f} name="weeks_ahead" label={t("bookset.weeks")} hint={t("bookset.weeksHint")} />
        <Num f={f} name="cancel_hours" label={t("bookset.cancel")} hint={t("bookset.cancelHint")} />
        <Num f={f} name="no_show_minutes" label={t("bookset.missed")} hint={t("bookset.missedHint")} />
        <Num f={f} name="pass_minutes" label={t("bookset.pass")} />
        <Num f={f} name="hold_minutes" label={t("bookset.hold")} />
        <Num f={f} name="reminder_hours" label={t("bookset.reminder")} />
        <Num f={f} name="settle_hours" label={t("bookset.settle")} hint={t("bookset.settleHint")} />
      </Pair>
      <Check checked={f.on.follow_up_on} onChange={(follow_up_on) => f.flip({ follow_up_on })} label={t("bookset.followUp")} sub={t("bookset.followUpSub")} />
      <p className="tiny">{t("bookset.offersMails")}</p>
      <Note tone="t-n" icon="info">{t("bookset.kept")}</Note>
    </Panel>
  );
}

export function MarksPart({ f }: P) {
  const { t } = useI18n();
  return (
    <Panel title={t("marks.title")} id="set-marks">
      <Pair>
        <Num f={f} name="strikes_count" label={t("markset.count")} />
        <Num f={f} name="strikes_days" label={t("markset.days")} />
        <Num f={f} name="strikes_block_days" label={t("markset.block")} />
      </Pair>
      <p className="sub">{t("markset.sub")}</p>
    </Panel>
  );
}

export function FeePart({ f, waiting }: P & { waiting: number }) {
  const { t, rich } = useI18n();
  const { money } = useFormat();
  const amount = amountOf(f.text.fee_amount);
  return (
    <Panel title={t("latefee.title")} id="set-fee">
      <Switch on={f.on.fee_on} onChange={(fee_on) => f.flip({ fee_on })} label={t("latefee.on")} sub={f.on.fee_on ? t("latefee.onSub", { hours: f.text.fee_waive_hours }) : t("latefee.offSub")} />
      {!f.on.fee_on && waiting > 0 ? <Note icon="info">{t("latefee.waiting", { n: waiting })}</Note> : null}
      {f.on.fee_on ? (
        <>
          <Pair>
            <Words f={f} name="fee_amount" label={t("latefee.amount")} hint={t("latefee.amountHint")} mono />
            <Words f={f} name="typical_loss" label={t("latefee.loss")} hint={t("latefee.lossHint")} mono />
            <Words f={f} name="typical_loss_note" label={t("latefee.how")} hint={t("latefee.howHint")} max={140} />
            <Num f={f} name="fee_waive_hours" label={t("latefee.waive")} />
          </Pair>
          <div className="s-quote"><span className="tiny">{t("latefee.seen")}</span><p style={{ marginTop: 4 }}>{rich("latefee.words", { hours: Number(f.text.cancel_hours) || 0, amount: money(amount === null || Number.isNaN(amount) ? 0 : amount) })}</p></div>
          <p className="tiny">{t("latefee.only")}</p>
        </>
      ) : null}
    </Panel>
  );
}

export function ListPart({ f }: P) {
  const { t } = useI18n();
  return (
    <Panel title={t("listset.title")} id="set-list">
      <Pair>
        <Num f={f} name="list_cutoff_hours" label={t("listset.closes")} />
        <Num f={f} name="claim_minutes" label={t("listset.claim")} hint={t("listset.claimHint")} />
        <Num f={f} name="promoted_free_minutes" label={t("listset.moved")} hint={t("listset.movedHint")} />
      </Pair>
      <Pair>
        <Words f={f} name="quiet_from" label={t("listset.quietFrom")} type="time" mono />
        <Words f={f} name="quiet_to" label={t("listset.quietTo")} type="time" mono />
      </Pair>
      <p className="tiny">{t("listset.quietSub")}</p>
    </Panel>
  );
}

const HANDS = [["hand_bank", "bank"], ["hand_till", "till"], ["hand_terminal", "terminal"]] as const;
export function HandPart({ f }: P) {
  const { t } = useI18n();
  return (
    <Panel title={t("handset.title")} id="set-hand">
      {HANDS.map(([column, way]) => <Check key={column} checked={f.on[column]} onChange={(on) => f.flip({ [column]: on })} label={t(`pay.${way}`)} sub={t(`handset.${way}`)} />)}
      <Note tone="t-n" icon="info">{t("handset.notes")}</Note>
    </Panel>
  );
}

export function SignInPart({ f }: P) {
  const { t } = useI18n();
  return (
    <Panel title={t("signset.title")} id="set-signin">
      <Pair>
        <Num f={f} name="keep_signed_in_days" label={t("signset.keep")} />
        <Num f={f} name="idle_days" label={t("signset.idle")} />
      </Pair>
      <p className="tiny">{t("signset.sub")}</p>
    </Panel>
  );
}

const LOOKS = ["tempo", "soft", "poster"] as const;
export function LookPart({ f }: P) {
  const { t } = useI18n();
  const held = f.text.accent.trim() !== "" && f.wrong.accent === undefined;
  return (
    <Panel title={t("lookset.title")} id="set-look">
      <Pair>
        <Select label={t("lookset.look")} hint={t("lookset.lookHint")} value={f.text.look || "tempo"} options={LOOKS.map((x) => ({ value: x, label: t(`lookset.${x}` as MessageKey) }))} onChange={(look) => f.set({ look })} />
        <Words f={f} name="accent" label={t("lookset.accent")} hint={t("lookset.accentHint")} max={7} mono />
      </Pair>
      {held ? <p className="row tiny" style={{ gap: 8 }}><span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: 6, background: f.text.accent.trim() }} />{t("lookset.accentGood")}</p> : null}
      <p className="tiny"><Icon name="info" size={13} style={{ display: "inline-block", verticalAlign: "-2px" }} /> {t("lookset.logo")}</p>
    </Panel>
  );
}
