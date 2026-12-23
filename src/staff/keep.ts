/**
 * The sample studio's rows, kept as Adminium keeps them: a write goes through the manifest's own rules. A move of a state
 * that is not allowed is refused, stamps and copies are filled, sums and formulas follow, and a booking that ends badly
 * leaves its mark and its flat fee. So a screen tried on the sample meets the answers a live install gives.
 *
 * Only what the staff screens write is here; Adminium does the judging on a live install.
 */
import { SAMPLE_ZONE } from "../data/sample.ts";
import { value, type Expr, type Row as WorkRow } from "../data/worked.ts";
import type { Row } from "../data/rows.ts";
import type { Column, Table } from "../manifest/columns.ts";
import { ISSUES } from "../manifest/issues.ts";
import { STATES } from "../manifest/states.ts";
import { TABLES } from "../manifest/tables.ts";
import { dayIn } from "../i18n/format.ts";

/** A write Adminium would refuse, with its word for why. */
export class SaveRefused extends Error {
  readonly code: string;
  readonly details: Record<string, unknown>;
  constructor(code: string, details: Record<string, unknown> = {}) {
    super(code);
    this.name = "SaveRefused";
    this.code = code;
    this.details = details;
  }
}

type Rules = Record<string, unknown>;
interface Copy { via: string; from: string; mode?: string; follow?: boolean }
interface Rollup { from: string; via: string; sum?: string; count?: true; where?: { column: string; eq: unknown } }
interface Moment { column?: string; via?: string; or?: Moment[]; plus?: { hours?: unknown; minutes?: unknown } }
interface Need { time?: { after?: Moment; before?: Moment }; where?: { column: string; lte?: number }[]; linked?: { via: string; where: { column: string; eq?: string; in?: string[] }[] }[] }
type Move = string | { to: string; requires?: Need; roles?: string[] };

const tableOf = new Map<string, Table>(TABLES.map((t) => [t.ref, t]));
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export class Keeper {
  readonly tables: Map<string, Row[]>;
  private readonly now: () => number;
  private readonly who: string;
  /** Counts the rows made. Two people at one studio share it, so no two rows get the same id. */
  private readonly made: { n: number };
  constructor(tables: Map<string, Row[]>, now: () => number, who: string, made: { n: number } = { n: 0 }) {
    this.made = made;
    this.tables = tables;
    this.now = now;
    this.who = who;
  }

  list(table: string): Row[] {
    if (!this.tables.has(table)) this.tables.set(table, []);
    return this.tables.get(table)!;
  }
  find(table: string, id: unknown): Row | undefined {
    return id === null || id === undefined ? undefined : this.list(table).find((r) => String(r["id"]) === String(id));
  }
  setting(column: string): unknown {
    return this.list("settings")[0]?.[column] ?? null;
  }
  private amount(v: unknown): number {
    return typeof v === "number" ? v : Number(this.setting((v as { column: string }).column) ?? 0);
  }
  private moment(row: Row, m: Moment, table: string): number | null {
    let from = row;
    if (m.via !== undefined) from = this.find(this.refOf(table, m.via), row[m.via]) ?? {};
    const own = m.column === undefined ? null : (from[m.column] as string | null | undefined);
    if (own !== null && own !== undefined) return Date.parse(own) + this.amount(m.plus?.hours ?? 0) * 3_600_000 + this.amount(m.plus?.minutes ?? 0) * 60_000;
    for (const one of m.or ?? []) {
      const at = this.moment(row, one, table);
      if (at !== null) return at;
    }
    return null;
  }
  private refOf(table: string, column: string): string {
    return tableOf.get(table)!.columns.find((c) => c.ref === column)!.references!;
  }

  // ── the life of a row ──
  private judge(table: string, before: Row, after: Row, role: string): void {
    const life = STATES[table] as { column: string; moves: Record<string, Move[]>; lock?: { when: string[]; except: string[] } } | undefined;
    if (life === undefined) return;
    const [from, to] = [String(before[life.column]), String(after[life.column])];
    if (from === to) {
      const moved = Object.keys(after).filter((k) => after[k] !== before[k] && !life.lock?.except.includes(k));
      if (life.lock?.when.includes(from) === true && moved.length > 0) throw new SaveRefused("STATE_LOCKED", { state: from });
      return;
    }
    const move = (life.moves[from] ?? []).find((m) => (typeof m === "string" ? m : m.to) === to);
    if (move === undefined) throw new SaveRefused("STATE_MOVE", { from, to });
    if (typeof move === "string") return;
    if (move.roles !== undefined && role !== "owner" && !move.roles.includes(role)) throw new SaveRefused("STATE_MOVE", { from, to });
    const need = move.requires;
    const past = need?.time?.after === undefined ? null : this.moment(after, need.time.after, table);
    if (past !== null && this.now() < past) throw new SaveRefused("STATE_TOO_EARLY", { from: new Date(past).toISOString() });
    const until = need?.time?.before === undefined ? null : this.moment(after, need.time.before, table);
    if (until !== null && this.now() >= until) throw new SaveRefused("STATE_TOO_LATE", { until: new Date(until).toISOString() });
    for (const link of need?.linked ?? []) {
      const parent = this.find(this.refOf(table, link.via), after[link.via]);
      for (const w of link.where) if (!(w.in ?? [w.eq]).includes(String(parent?.[w.column]))) throw new SaveRefused("STATE_MOVE", { from, to });
    }
  }

  // ── what is worked out ──
  private stamp(table: string, column: Column, before: Row | null, after: Row): void {
    const rule = (column.rules as Rules | undefined)?.["stamp"] as { set: unknown; on: unknown } | undefined;
    if (rule === undefined) return;
    const fires = (Array.isArray(rule.on) ? rule.on : [rule.on]).some((on: unknown) => {
      if (on === "create") return before === null;
      const o = on as { column?: string; values?: unknown[]; filled?: boolean; columns?: string[] };
      if (o.columns !== undefined) return o.columns.some((c) => before?.[c] !== after[c]);
      const is = o.filled === true ? (after[o.column!] ?? null) !== null : o.values!.includes(after[o.column!]);
      const was = before === null ? false : o.filled === true ? (before[o.column!] ?? null) !== null : o.values!.includes(before[o.column!]);
      return is && !was;
    });
    if (!fires) return;
    if (rule.set === "now") after[column.ref] = column.type === "date" ? dayIn(new Date(this.now()).toISOString(), SAMPLE_ZONE) : new Date(this.now()).toISOString();
    else if (rule.set === "user-name") after[column.ref] = this.who;
    else {
      const set = rule.set as { addMinutes?: { minutes?: unknown; hours?: unknown }; moment?: Moment };
      const at = set.moment !== undefined ? this.moment(after, set.moment, table) : this.now() + this.amount(set.addMinutes?.minutes ?? 0) * 60_000 + this.amount(set.addMinutes?.hours ?? 0) * 3_600_000;
      after[column.ref] = at === null ? null : new Date(at).toISOString();
    }
  }
  private work(table: string, row: Row, before: Row | null): void {
    const t = tableOf.get(table)!;
    for (const c of t.columns) this.stamp(table, c, before, row);
    this.figure(t, row, before);
    // A moment counted from a copied one is there only once the copy is.
    const late = before === null ? t.columns.filter((c) => c.rules?.["stamp"] !== undefined && (row[c.ref] ?? null) === null) : [];
    for (const c of late) this.stamp(table, c, before, row);
    if (late.some((c) => (row[c.ref] ?? null) !== null)) this.figure(t, row, before);
  }
  private figure(t: Table, row: Row, before: Row | null): void {
    const table = t.ref;
    for (let pass = 0; pass < 6; pass += 1) {
      let moved = false;
      const set = (column: string, next: unknown) => {
        if ((row[column] ?? null) === (next ?? null)) return;
        row[column] = next ?? null;
        moved = true;
      };
      for (const c of t.columns) {
        const rules = (c.rules ?? {}) as Rules;
        const copy = rules["copy"] as Copy | undefined;
        if (copy !== undefined && (before === null || before[copy.via] !== row[copy.via] || copy.follow === true)) {
          const typed = before === null && copy.mode !== "always" && (row[c.ref] ?? null) !== null;
          if (!typed) set(c.ref, this.find(this.refOf(table, copy.via), row[copy.via])?.[copy.from] ?? null);
        }
        const by = rules["linkBy"] as { table: string; on: { column: string; equals: string }[] } | undefined;
        if (by !== undefined) set(c.ref, this.list(by.table).find((other) => by.on.every((o) => (row[o.equals] ?? null) !== null && String(other[o.column]) === String(row[o.equals])))?.["id"] ?? null);
        const sum = rules["rollup"] as Rollup | undefined;
        if (sum !== undefined) {
          const mine = this.list(sum.from).filter((r) => String(r[sum.via]) === String(row["id"]) && (sum.where === undefined || r[sum.where.column] === sum.where.eq));
          set(c.ref, sum.count === true ? mine.length : cents(mine.reduce((n, r) => n + Number(r[sum.sum!] ?? 0), 0)));
        }
        const band = rules["band"] as { table: string; min: string; value: string; scope?: { column: string; equals: string }[] } | undefined;
        if (band !== undefined) {
          const at = Number(row[band.value] ?? 0);
          const fits = this.list(band.table)
            .filter((s) => (band.scope ?? []).every((x) => (row[x.equals] ?? null) !== null && String(s[x.column]) === String(row[x.equals])) && Number(s[band.min]) <= at)
            .sort((a, b) => Number(b[band.min]) - Number(a[band.min]))[0];
          set(c.ref, fits?.["id"] ?? null);
        }
        const formula = rules["formula"] as Expr | undefined;
        if (formula !== undefined) set(c.ref, value(formula, row as WorkRow));
      }
      // Read from its kind of class at every save, as the timetable's rules have it.
      if (table === "sessions") for (const c of ["group_id", "wide_group_id"]) set(c, this.find("class_types", row["class_type_id"])?.[c] ?? null);
      if (!moved) return;
    }
  }
  /** Whatever counts this row, or copies from it, is worked out again. */
  private ripple(table: string, row: Row, depth = 0): void {
    if (depth > 3) return;
    for (const t of TABLES) {
      const counts = t.columns.filter((c) => (c.rules?.["rollup"] as Rollup | undefined)?.from === table);
      for (const via of new Set(counts.map((c) => (c.rules!["rollup"] as Rollup).via))) this.again(t.ref, this.find(t.ref, row[via]), depth);
      const follows = t.columns.filter((c) => (c.rules?.["copy"] as Copy | undefined)?.follow === true && this.refOf(t.ref, (c.rules!["copy"] as Copy).via) === table);
      for (const via of new Set(follows.map((c) => (c.rules!["copy"] as Copy).via))) for (const child of this.list(t.ref).filter((r) => String(r[via]) === String(row["id"]))) this.again(t.ref, child, depth);
    }
  }
  private again(table: string, row: Row | undefined, depth: number): void {
    if (row === undefined) return;
    const before = { ...row };
    this.work(table, row, before);
    if (Object.keys(row).some((k) => row[k] !== before[k])) this.ripple(table, row, depth + 1);
  }
  private issue(table: string, before: Row | null, row: Row): void {
    for (const rule of ISSUES) {
      if (rule.when.table !== table || !rule.when.to.includes(Number(row[rule.when.column])) || rule.when.to.includes(Number(before?.[rule.when.column]))) continue;
      if (this.list(rule.make).some((r) => String(r[rule.link]) === String(row["id"]))) continue;
      const at = (path: string): unknown => { const [own, far] = path.split(".") as [string, string?]; return far === undefined ? row[own] : this.find(this.refOf(table, own), row[own])?.[far]; };
      if (!rule.where.every((w) => (w.in as unknown[]).includes(at(w.column)))) continue;
      this.create(rule.make, { [rule.link]: row["id"], ...Object.fromEntries(Object.entries(rule.values).map(([k, v]) => [k, row[(v as { from: string }).from]])) });
    }
  }

  // ── writes ──
  create(table: string, values: Row): Row {
    const t = tableOf.get(table)!;
    const row: Row = { id: `new-${table}-${String((this.made.n += 1))}` };
    for (const c of t.columns) {
      if (c.role === "pk") continue;
      const from = (c.rules?.["default"] as { from?: { column: string } } | undefined)?.from;
      const code = c.rules?.["code"] as { prefix?: string } | undefined;
      row[c.ref] = values[c.ref] ?? (code !== undefined ? `${code.prefix ?? ""}${String(100_000 + this.made.n)}` : c.default === "now" ? new Date(this.now()).toISOString() : from !== undefined ? this.setting(from.column) : (c.default ?? null));
    }
    this.unique(t, row);
    this.work(table, row, null);
    this.unique(t, row);
    this.list(table).push(row);
    this.ripple(table, row);
    this.issue(table, null, row);
    return row;
  }
  private unique(t: Table, row: Row): void {
    const sets = [...(t.unique ?? []), ...t.columns.filter((c) => c.unique === true).map((c) => [c.ref])];
    for (const set of sets) {
      if (set.some((c) => (row[c] ?? null) === null)) continue;
      if (this.list(t.ref).some((r) => r !== row && String(r["id"]) !== String(row["id"]) && set.every((c) => String(r[c]) === String(row[c])))) throw new SaveRefused("UNIQUE", { columns: set });
    }
  }
  update(table: string, id: string, patch: Row, role: string): Row {
    const row = this.find(table, id);
    if (row === undefined) throw new SaveRefused("NOT_FOUND", { table });
    const before = { ...row };
    const next = { ...row, ...patch };
    this.judge(table, before, next, role);
    this.unique(tableOf.get(table)!, next);
    Object.assign(row, patch);
    this.work(table, row, before);
    this.ripple(table, row);
    this.issue(table, before, row);
    return row;
  }
  /** Copies taken anew through the links named, as when a rule given later reaches a row made before it. */
  copyAgain(table: string, id: string, links: readonly string[]): void {
    const row = this.find(table, id);
    if (row !== undefined) this.work(table, row, { ...row, ...Object.fromEntries(links.map((c) => [c, undefined])) });
  }
  remove(table: string, id: string): void {
    const rows = this.list(table);
    const at = rows.findIndex((r) => String(r["id"]) === id);
    if (at < 0) return;
    for (const t of TABLES) for (const c of t.columns) if (c.references === table && this.list(t.ref).some((r) => String(r[c.ref]) === id)) throw new SaveRefused("REFERENCED", { table: t.ref });
    const [gone] = rows.splice(at, 1);
    this.ripple(table, gone!);
  }
}
