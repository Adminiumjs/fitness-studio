/** Earnings' tables, read as this person may: what a class paid, a month's statement, a payout. Nothing of it is worked out here. */
import { idOf, num, str, type Row } from "../data/rows.ts";
import { rowsFor } from "./facts.ts";
import type { StaffPort } from "./port.ts";

export interface PayLine { id: string; payee: string; kind: string; title: string; on: string; amount: number; at: string | null; session: string | null; why: string | null }
export interface Statement { id: string; no: string; payee: string; until: string; issued: string; lines: number; total: number; paid: number }
export interface Payout { statement: string | null; payee: string; amount: number; on: string; way: string | null; by: string | null }

export const hasEarnings = (port: StaffPort): boolean => port.addOns().includes("earnings") && port.me().can("earnings/lines", "read");

const lineOf = (r: Row): PayLine => ({ id: String(r["id"]), payee: String(r["payee_id"]), kind: str(r["kind"]) ?? "", title: str(r["label"]) ?? "", on: String(r["on"]), amount: num(r["amount"]) ?? 0, at: str(r["written_at"]), session: idOf(r["source_row"]), why: str(r["why"]) });
/** The lines from a day on, newest first. A payout is a line of Earnings too: it is money sent, and stands with the statements. */
export async function linesSince(port: StaffPort, from: string): Promise<PayLine[]> {
  const rows = await port.rows("earnings/lines", { where: [{ column: "on", op: "gte", value: from }] });
  return rows.map(lineOf).filter((l) => l.kind === "class" || l.kind === "correction").sort((a, b) => b.on.localeCompare(a.on));
}
export const statementsOf = async (port: StaffPort): Promise<Statement[]> =>
  (port.me().can("earnings/statements", "read") ? await port.rows("earnings/statements") : []).map((r) => ({ id: String(r["id"]), no: str(r["number"]) ?? "", payee: String(r["payee_id"]), until: String(r["period_to"]), issued: String(r["issued_on"]), lines: num(r["line_count"]) ?? 0, total: num(r["total"]) ?? 0, paid: num(r["paid"]) ?? 0 })).sort((a, b) => b.no.localeCompare(a.no));
export const payoutsOf = async (port: StaffPort): Promise<Payout[]> =>
  (port.me().can("earnings/payouts", "read") ? await port.rows("earnings/payouts") : []).map((r) => ({ statement: idOf(r["statement_id"]), payee: String(r["payee_id"]), amount: num(r["amount"]) ?? 0, on: String(r["paid_on"]), way: str(r["method"]), by: str(r["recorded_by"]) }));
/** The classes behind lines, as far as this person reads them: a line of a class elsewhere has none. */
export const classesOf = async (port: StaffPort, lines: readonly PayLine[]): Promise<Map<string, Row>> =>
  new Map((await rowsFor(port, "sessions", "id", [...new Set(lines.map((l) => l.session).filter((x): x is string => x !== null))])).map((r) => [String(r["id"]), r]));

export interface Payee { id: string; name: string; code: string }
export const payeesOf = async (port: StaffPort): Promise<Payee[]> =>
  (port.addOns().includes("earnings") && port.me().can("earnings/payees", "read") ? await port.rows("earnings/payees") : []).filter((r) => str(r["code"]) !== null).map((r) => ({ id: String(r["id"]), name: str(r["name"]) ?? "", code: String(r["code"]) }));

/** What a rule pays for so many people: a base with a sum a head and a bonus, or a step of its table. */
export function payFor(rule: Row, steps: readonly Row[], heads: number): number {
  if (rule["basis"] === "scale") {
    const fit = steps.filter((s) => String(s["scale_id"]) === String(rule["scale_id"]) && (num(s["from_heads"]) ?? 0) <= heads).sort((a, b) => (num(b["from_heads"]) ?? 0) - (num(a["from_heads"]) ?? 0))[0];
    return num(fit?.["amount"]) ?? 0;
  }
  const bonusFrom = num(rule["bonus_from"]) ?? 0;
  return Math.round(((num(rule["base"]) ?? 0) + (num(rule["per_head"]) ?? 0) * Math.max(0, heads - (num(rule["above"]) ?? 0)) + (bonusFrom > 0 && heads >= bonusFrom ? (num(rule["bonus"]) ?? 0) : 0)) * 100) / 100;
}
