/** The studio's settings as a page edits them: typed as text, judged as the row will be, and only what changed is written. */
import { useState } from "react";

import { num, str, yes, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { accentReads } from "../../../lib/accent.ts";
import type { House } from "../../../staff/facts.ts";
import { amountOf } from "../prices/PlanSheet.tsx";

/** Whole numbers, and what Adminium takes for each. */
export const WHOLE = {
  open_days: [1, 365], members_earlier_hours: [0, 336], weeks_ahead: [1, 26], cancel_hours: [0, 168], no_show_minutes: [0, 60], pass_minutes: [5, 240], hold_minutes: [5, 120], reminder_hours: [1, 72],
  list_cutoff_hours: [0, 72], claim_minutes: [5, 720], promoted_free_minutes: [0, 1440], strikes_count: [1, 20], strikes_days: [1, 365], strikes_block_days: [1, 90], fee_waive_hours: [1, 168], settle_hours: [0, 336],
  consent_age: [13, 18], keep_signed_in_days: [1, 30], idle_days: [1, 7],
} as const satisfies Record<string, readonly [number, number]>;
const MONEY = ["fee_amount", "typical_loss"] as const;
const WORDS = ["studio_name", "legal_name", "tagline", "address", "country", "email", "phone", "announcement", "currency", "vat_rate", "legal_profile", "opening", "release_day", "release_time", "quiet_from", "quiet_to", "typical_loss_note", "look", "accent"] as const;
const SWITCHES = ["fee_on", "follow_up_on", "hand_bank", "hand_till", "hand_terminal", "kiosk_on"] as const;
export type Whole = keyof typeof WHOLE;
export type Text = Whole | (typeof MONEY)[number] | (typeof WORDS)[number];
export type Flip = (typeof SWITCHES)[number];
const ALL: readonly Text[] = [...(Object.keys(WHOLE) as Whole[]), ...MONEY, ...WORDS];
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The age from which somebody may sign in for themself, as each country's law has it by default. */
export const CONSENT_AGE: Record<string, string> = { de: "16", uk: "13", us: "13", other: "16" };

export interface SettingsForm {
  text: Record<Text, string>;
  on: Record<Flip, boolean>;
  set(patch: Partial<Record<Text, string>>): void;
  flip(patch: Partial<Record<Flip, boolean>>): void;
  wrong: Partial<Record<Text, string>>;
  /** What a save writes; empty when nothing changed. */
  changed: Row;
  good: boolean;
  reset(): void;
}
const textOf = (row: Row): Record<Text, string> => Object.fromEntries(ALL.map((c) => [c, c === "vat_rate" ? String(num(row[c]) ?? "") : (MONEY as readonly string[]).includes(c) ? (num(row[c])?.toFixed(2) ?? "") : c.endsWith("_time") || c.startsWith("quiet_") ? (str(row[c]) ?? "").slice(0, 5) : String(row[c] ?? "")])) as Record<Text, string>;
const flipsOf = (row: Row): Record<Flip, boolean> => Object.fromEntries(SWITCHES.map((c) => [c, yes(row[c])])) as Record<Flip, boolean>;

export function useSettings(house: House): SettingsForm {
  const { t } = useI18n();
  const row = house.settings;
  const [start] = useState(() => ({ text: textOf(row), on: flipsOf(row) }));
  const [saved, setSaved] = useState(start);
  const [text, setText] = useState(start.text);
  const [on, setOn] = useState(start.on);
  // After a save the row read again is what the next change is told from.
  const fresh = { text: textOf(row), on: flipsOf(row) };
  if (JSON.stringify(fresh) !== JSON.stringify(saved)) setSaved(fresh);

  const wrong: Partial<Record<Text, string>> = {};
  for (const [c, [from, to]] of Object.entries(WHOLE)) if (!(/^\d+$/.test(text[c as Whole].trim()) && Number(text[c as Whole]) >= from && Number(text[c as Whole]) <= to)) wrong[c as Whole] = t("form.between", { from, to });
  for (const c of MONEY) { const n = amountOf(text[c]); if (Number.isNaN(n)) wrong[c] = t("form.amount"); }
  const [fee, loss] = [amountOf(text.fee_amount), amountOf(text.typical_loss)];
  if (on.fee_on && wrong.typical_loss === undefined && loss === null) wrong.typical_loss = t("latefee.lossFirst");
  if (on.fee_on && wrong.fee_amount === undefined && !(fee !== null && fee > 0)) wrong.fee_amount = t("form.amount");
  if (on.fee_on && wrong.fee_amount === undefined && fee !== null && loss !== null && !Number.isNaN(loss) && fee > loss) wrong.fee_amount = t("latefee.over");
  if (text.studio_name.trim() === "") wrong.studio_name = t("studioset.nameFirst");
  if (text.email.trim() !== "" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.email.trim())) wrong.email = t("form.email");
  if (text.country.trim() !== "" && !/^[A-Za-z]{2}$/.test(text.country.trim())) wrong.country = t("studioset.countryBad");
  if (!/^[A-Za-z]{3}$/.test(text.currency.trim())) wrong.currency = t("studioset.currencyBad");
  if (!(/^\d{1,2}([.,]\d{1,2})?$/.test(text.vat_rate.trim()) && Number(text.vat_rate.replace(",", ".")) <= 50)) wrong.vat_rate = t("form.between", { from: 0, to: 50 });
  if (text.opening === "weekly" && !CLOCK.test(text.release_time)) wrong.release_time = t("bookset.timeFirst");
  if ((text.quiet_from === "") !== (text.quiet_to === "")) wrong[text.quiet_from === "" ? "quiet_from" : "quiet_to"] = t("listset.quietBoth");
  if (text.accent.trim() !== "" && !accentReads(text.accent.trim())) wrong.accent = t("lookset.accentBad");

  const asRow = (c: Text): unknown => {
    const v = text[c].trim();
    if (c in WHOLE) return Number(v);
    if ((MONEY as readonly string[]).includes(c)) return amountOf(v) ?? (c === "fee_amount" ? 0 : null);
    if (c === "vat_rate") return Number(v.replace(",", "."));
    if (c === "country" || c === "currency") return v === "" ? null : v.toUpperCase();
    return v === "" ? null : v;
  };
  const changed: Row = {};
  for (const c of ALL) if (text[c].trim() !== saved.text[c].trim()) changed[c] = asRow(c);
  for (const c of SWITCHES) if (on[c] !== saved.on[c]) changed[c] = on[c];
  return {
    text, on, wrong, changed, good: Object.keys(wrong).length === 0,
    set: (patch) => setText((now) => ({ ...now, ...patch })), flip: (patch) => setOn((now) => ({ ...now, ...patch })),
    reset: () => { setText(saved.text); setOn(saved.on); },
  };
}
