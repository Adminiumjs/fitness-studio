/** The booking rules a location or a kind of class may set for itself. Left empty, they are the studio's. */
import { TextField } from "../../../components/ui.tsx";
import { num, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { setting, type House } from "../../../staff/facts.ts";
import { Pair, Switch } from "../../../staff/parts.tsx";

export const OWN_RULES = ["cancel_hours", "list_cutoff_hours", "open_days"] as const;
/** A kind of class also says when its reminder goes: a private wants a day, a lunchtime class two hours. */
export const KIND_RULES = [...OWN_RULES, "reminder_hours"] as const;
type Rule = (typeof KIND_RULES)[number];
export type RuleForm = Partial<Record<Rule, string>>;
const MOST: Record<Rule, [number, number]> = { cancel_hours: [0, 168], list_cutoff_hours: [0, 72], open_days: [1, 365], reminder_hours: [1, 72] };

const used = (form: RuleForm) => KIND_RULES.filter((c) => form[c] !== undefined);
export const rulesFrom = (row: Row | null, which: readonly Rule[] = OWN_RULES): RuleForm => Object.fromEntries(which.map((c) => [c, num(row?.[c]) === null ? "" : String(num(row?.[c]))]));
export const ruleBad = (c: Rule, v: string): boolean => v !== "" && !(Number.isInteger(Number(v)) && Number(v) >= MOST[c][0] && Number(v) <= MOST[c][1]);
export const rulesGood = (form: RuleForm): boolean => used(form).every((c) => !ruleBad(c, form[c]!));
export const ruleValues = (form: RuleForm): Row => Object.fromEntries(used(form).map((c) => [c, form[c] === "" ? null : Number(form[c])]));

export function OwnRules({ house, form, onChange, words }: { house: House; form: RuleForm; onChange: (form: RuleForm) => void; words: string }) {
  const { t } = useI18n();
  return (
    <section className="col">
      <h3 className="h3">{t("kind.ownRules")}</h3>
      {used(form).map((c) => (
        <div key={c} className="col" style={{ gap: 8 }}>
          <Switch on={form[c] !== ""} onChange={(on) => onChange({ ...form, [c]: on ? String(setting(house, c)) : "" })} label={t(`rule.${c}`)} sub={form[c] === "" ? t(c === "open_days" ? "rule.asDays" : "rule.asHours", { n: setting(house, c) }) : t("rule.setHere")} />
          {form[c] === "" ? null : (
            <Pair>
              <TextField label={t(c === "open_days" ? "rule.days" : "rule.hours")} type="number" className="m" min={MOST[c][0]} max={MOST[c][1]} value={form[c]} error={ruleBad(c, form[c]!) ? t("form.between", { from: MOST[c][0], to: MOST[c][1] }) : undefined} onChange={(e) => onChange({ ...form, [c]: e.target.value })} />
            </Pair>
          )}
        </div>
      ))}
      <p className="tiny">{words}</p>
    </section>
  );
}
