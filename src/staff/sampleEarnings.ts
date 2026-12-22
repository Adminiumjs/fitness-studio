/**
 * Earnings' tables as the sample has them: a line for each settled class that pays, one correction, and September's
 * statements with their payouts. Earnings itself writes them on a live install.
 */
import { num, str, type Row } from "../data/rows.ts";
import { SAMPLE_ZONE } from "../data/sample.ts";
import { instantIn } from "../i18n/format.ts";
import type { Keeper } from "./keep.ts";
import { CLASS_SOURCE } from "./pay.ts";
import extra from "./sample-extra.json" with { type: "json" };

const at = (moment: string) => instantIn(moment.slice(0, 10), moment.slice(11, 16), SAMPLE_ZONE);

export function earningsRows(keep: Keeper, table: string): Row[] {
  switch (table) {
    case "lines": {
      const fixed = new Map(extra.corrections.map((c) => [c.session, c]));
      const settled = keep.list("sessions").filter((s) => s["state"] === "settled" && (num(s["pays_line"]) === 1 || str(s["pay_late_code"]) !== null)).map((s): Row => {
        const c = fixed.get(String(s["id"]));
        return { id: `line-${String(s["id"])}`, payee_id: s["instructor_id"], kind: "share", on: String(s["starts_at"]).slice(0, 10), label: s["title"], amount: (num(s["pay"]) ?? 0) - (c?.amount ?? 0), currency: "EUR", written_at: s["settles_at"], source_table: CLASS_SOURCE, source_row: s["id"], why: null };
      });
      const corrections = extra.corrections.map((c, i): Row => {
        const s = keep.find("sessions", c.session);
        return { id: `fix-${String(i)}`, payee_id: s?.["instructor_id"] ?? null, kind: "correction", on: c.at.slice(0, 10), label: null, amount: c.amount, currency: "EUR", written_at: at(c.at), source_table: "earnings:corrections", source_row: String(i + 1), why: c.why };
      });
      return [...settled, ...corrections];
    }
    // Felix has a payee and no code here yet: the missing pay rule is one thing, whom it is paid to another.
    case "payees":
      return keep.list("instructors").filter((i) => i["employed"] !== true).map((i): Row => ({ id: i["id"], name: i["name"], kind: "staff", code: str(i["payee_code"]) ?? "HL-PAY-08", self_billed: i["self_billing"], active: true }));
    case "statements":
      return extra.statements.map((s): Row => ({ id: s.no, number: s.no, payee_id: s.instructor, period_to: `${s.month}-30`, issued_on: s.issued, line_count: s.lines, total: s.total, paid: s.total, unpaid: 0, self_billed: true, currency: "EUR" }));
    case "payouts":
      return extra.statements.map((s): Row => ({ id: `out-${s.no}`, statement_id: s.no, payee_id: s.instructor, amount: s.total, paid_on: extra.payouts.at.slice(0, 10), method: extra.payouts.way, recorded_by: extra.payouts.by }));
    default:
      return [];
  }
}
