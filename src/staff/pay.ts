/**
 * Earnings' tables, read as this person may: what a class paid, a month's statement, a payout. Nothing of it is worked out
 * here. And what is missing there: who teaches and is no payee yet, and the settled classes no line was written for.
 */
import { idOf, num, str, yes, type Row } from "../data/rows.ts";
import { addDays } from "../i18n/format.ts";
import { klassOf, rowsFor, todayOf, type Klass } from "./facts.ts";
import type { StaffPort } from "./port.ts";

/** A line of Earnings as the studio reads it. Earnings calls what a class pays a "share"; a correction names its reason and no class. */
export interface PayLine { id: string; payee: string; kind: "class" | "correction"; title: string; on: string; amount: number; at: string | null; session: string | null; why: string | null }
export interface Statement { id: string; no: string; payee: string; until: string; issued: string; lines: number; total: number; paid: number }
export interface Payout { statement: string | null; payee: string; amount: number; on: string; way: string | null; by: string | null }

export const hasEarnings = (port: StaffPort): boolean => port.addOns().includes("earnings") && port.me().can("earnings/lines", "read");

/** Where Earnings says a line of a class came from. Another app's lines in the same Earnings are not the studio's to show. */
export const CLASS_SOURCE = "fitness:sessions";
const ofClass = (r: Row): boolean => r["kind"] === "share" && r["source_table"] === CLASS_SOURCE;
const lineOf = (r: Row): PayLine => ({ id: String(r["id"]), payee: String(r["payee_id"]), kind: r["kind"] === "correction" ? "correction" : "class", title: str(r["label"]) ?? "", on: String(r["on"]).slice(0, 10), amount: num(r["amount"]) ?? 0, at: str(r["written_at"]), session: ofClass(r) ? idOf(r["source_row"]) : null, why: str(r["why"]) });
/** The lines from a day on, newest first. A payout is a line of Earnings too: it is money sent, and stands with the statements. */
export async function linesSince(port: StaffPort, from: string): Promise<PayLine[]> {
  const rows = await port.rows("earnings/lines", { where: [{ column: "on", op: "gte", value: from }] });
  return rows.filter((r) => ofClass(r) || r["kind"] === "correction").map(lineOf).sort((a, b) => b.on.localeCompare(a.on));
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

/** Somebody who teaches for pay and is missing in Earnings, or whose settled classes have no line there. */
export interface PayGap {
  teacher: Row;
  /** Whom Earnings has under their code. */
  payee: Payee | null;
  /** The studio knows which payee they are: only then do they see their own pay. */
  linked: boolean;
  /** Settled, with something to pay and no line. */
  classes: Klass[];
  /** Of those, the ones Earnings was asked for again and still has no line of: entered there by hand. */
  stuck: Klass[];
}
/** What waits for them, in the studio's money. */
export const dueOf = (g: PayGap): number => [...g.classes, ...g.stuck].reduce((n, c) => n + (c.pay ?? 0), 0);
/** The first day of last month: how far back pay is looked at. */
export const lastMonth = (port: StaffPort): string => `${addDays(`${todayOf(port).slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
const paidHere = (x: Row): boolean => !yes(x["employed"]) && idOf(x["pay_rule_id"]) !== null;
/** What Earnings lacks, of the classes since a day. Only the owner is told: nobody else reads what a class pays. */
export async function payGaps(port: StaffPort, from: string): Promise<PayGap[]> {
  if (port.me().role !== "owner" || !hasEarnings(port) || !port.me().can("earnings/payees", "read")) return [];
  // A line stands on its class's day by the server's clock, which can be the day before the studio's.
  const since = new Date(Date.parse(from) - 86_400_000).toISOString().slice(0, 10);
  const [teachers, payees, settled, lines] = await Promise.all([
    port.rows("instructors"), payeesOf(port),
    port.rows("sessions", { where: [{ column: "starts_at", op: "gte", value: `${from}T00:00:00.000Z` }, { column: "pays_late", op: "eq", value: 1 }, { column: "pay_elsewhere", op: "eq", value: false }] }),
    port.rows("earnings/lines", { where: [{ column: "on", op: "gte", value: since }] }),
  ]);
  const written = new Set(lines.filter(ofClass).map((l) => idOf(l["source_row"])));
  const open = settled.map(klassOf).filter((c) => !written.has(c.id)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return teachers.flatMap((teacher): PayGap[] => {
    const code = str(teacher["payee_code"]);
    const payee = code === null ? null : (payees.find((p) => p.code === code) ?? null);
    const theirs = open.filter((c) => c.teacherId === String(teacher["id"]));
    const linked = payee !== null && idOf(teacher["payee_id"]) === payee.id;
    if (theirs.length === 0 && (linked || !paidHere(teacher) || !yes(teacher["active"]))) return [];
    const asked = (c: Klass) => str(c.row["pay_late_code"]) !== null;
    return [{ teacher, payee, linked, classes: theirs.filter((c) => !asked(c)), stuck: theirs.filter(asked) }];
  });
}
/** Says which payee an instructor is, and has their waiting classes written: Adminium writes one line a class, with what it paid. */
export async function writeGap(port: StaffPort, gap: Pick<PayGap, "teacher" | "classes" | "linked">, payee: Payee): Promise<number> {
  if (!gap.linked) await port.update("instructors", String(gap.teacher["id"]), { payee_id: payee.id });
  for (const c of gap.classes) await port.update("sessions", c.id, { pay_late_code: payee.code });
  return gap.classes.length;
}
/** Paid in some other way: no line is asked for. */
export async function paidElsewhere(port: StaffPort, classes: readonly Klass[]): Promise<void> {
  for (const c of classes) await port.update("sessions", c.id, { pay_elsewhere: true });
}

/** What a rule pays for so many people: a base with a sum a head and a bonus, or a step of its table. */
export function payFor(rule: Row, steps: readonly Row[], heads: number): number {
  if (rule["basis"] === "scale") {
    const fit = steps.filter((s) => String(s["scale_id"]) === String(rule["scale_id"]) && (num(s["from_heads"]) ?? 0) <= heads).sort((a, b) => (num(b["from_heads"]) ?? 0) - (num(a["from_heads"]) ?? 0))[0];
    return num(fit?.["amount"]) ?? 0;
  }
  const bonusFrom = num(rule["bonus_from"]) ?? 0;
  return Math.round(((num(rule["base"]) ?? 0) + (num(rule["per_head"]) ?? 0) * Math.max(0, heads - (num(rule["above"]) ?? 0)) + (bonusFrom > 0 && heads >= bonusFrom ? (num(rule["bonus"]) ?? 0) : 0)) * 100) / 100;
}
