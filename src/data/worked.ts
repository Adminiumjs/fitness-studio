/**
 * What Adminium works out on a row (a copy, a formula, a band, a total), worked out for the sample.
 *
 * Sample rows are written as history: no rule runs on them but the totals. So the sample carries every worked-out value
 * itself, made here from the manifest's own rules, and none is typed. The contract compares them with what Adminium makes
 * of the same rows. Only the parts of the rules this app uses are here; an unknown one throws.
 */
import type { Column, Table } from "../manifest/columns.ts";

export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell> & { "@label"?: string };
export type Rows = Map<string, Row[]>;
/** A link's value, before it is written: the label of the row it names. */
const LINK = "→";
export const link = (label: string): string => `${LINK}${label}`;
export const linked = (cell: Cell | undefined): string | null => (typeof cell === "string" && cell.startsWith(LINK) ? cell.slice(LINK.length) : null);

export type Expr = number | string | Record<string, unknown>;
const cents = (n: number) => Math.round((n + Number.EPSILON) * 1e6) / 1e6;

export function value(expr: Expr, row: Row): Cell {
  if (typeof expr === "number") return expr;
  if (typeof expr === "string") return row[expr] ?? null;
  const [op, raw] = Object.entries(expr)[0] as [string, unknown];
  const args = (Array.isArray(raw) ? raw : [raw]) as Expr[];
  const numbers = () => args.map((a) => value(a, row)).map((v) => (typeof v === "boolean" ? Number(v) : v)) as (number | null)[];
  const all = (f: (ns: number[]) => number | null) => {
    const ns = numbers();
    return ns.some((n) => n === null) ? null : f(ns as number[]);
  };
  switch (op) {
    case "add": return all((ns) => cents(ns.reduce((a, b) => a + b, 0)));
    case "sub": return all(([a, b]) => cents(a! - b!));
    case "mul": return all((ns) => cents(ns.reduce((a, b) => a * b, 1)));
    case "div": return all(([a, b]) => (b === 0 ? null : a! / b!));
    case "min": return all((ns) => Math.min(...ns));
    case "max": return all((ns) => Math.max(...ns));
    case "round": {
      const n = value(args[0]!, row) as number | null;
      const places = 10 ** ((args[1] as number | undefined) ?? 0);
      return n === null ? null : Math.round((n + Number.EPSILON) * places) / places;
    }
    case "coalesce": return value(args[0]!, row) ?? value(args[1]!, row);
    case "if": return holds(args[0] as Record<string, unknown>, row) ? value(args[1]!, row) : value(args[2]!, row);
    case "shortName": {
      const name = row[raw as string];
      if (typeof name !== "string") return null;
      const words = name.trim().split(/\s+/);
      return words.length < 2 ? name : `${words[0]!} ${words.at(-1)![0]!}.`;
    }
    case "hoursBetween": {
      const [from, to] = (raw as [string, string]).map((c) => row[c]);
      return typeof from !== "string" || typeof to !== "string" ? null : cents((Date.parse(to) - Date.parse(from)) / 3_600_000);
    }
    default: throw new Error(`the sample does not work out "${op}"`);
  }
}
export function holds(condition: Record<string, unknown>, row: Row): boolean {
  const [op, raw] = Object.entries(condition)[0] as [string, never];
  const compare = (f: (a: number, b: number) => boolean) => {
    const [a, b] = (raw as Expr[]).map((e) => value(e, row));
    return a === null || b === null || a === undefined || b === undefined ? false : f(Number(a), Number(b));
  };
  switch (op) {
    case "eq": return row[(raw as [string, Cell])[0]] === (raw as [string, Cell])[1];
    case "neq": return (row[(raw as [string, Cell])[0]] ?? null) !== (raw as [string, Cell])[1];
    case "gt": return compare((a, b) => a > b);
    case "gte": return compare((a, b) => a >= b);
    case "lt": return compare((a, b) => a < b);
    case "lte": return compare((a, b) => a <= b);
    case "isNull": return (row[raw] ?? null) === null;
    case "same": return row[raw[0]] !== null && row[raw[0]] !== undefined && row[raw[0]] === row[raw[1]];
    case "and": return (raw as Record<string, unknown>[]).every((c) => holds(c, row));
    case "or": return (raw as Record<string, unknown>[]).some((c) => holds(c, row));
    default: throw new Error(`the sample does not judge "${op}"`);
  }
}

interface Rollup { from: string; via: string; sum?: string; count?: true; where?: { column: string; eq: Cell } }
interface Band { table: string; min: string; value: string; scope?: { column: string; equals: string }[] }

/** Fill every worked-out column of every row, until nothing moves. A copy the row already answers itself is left. */
export function workOut(tables: Table[], rows: Rows): void {
  const byLabel = new Map<string, Row>();
  for (const list of rows.values()) for (const row of list) if (row["@label"] !== undefined) byLabel.set(row["@label"], row);
  /** The columns each row says itself. */
  const typed = new Map<Row, Set<string>>();
  const defaults = (column: Column): Cell | undefined => (column.default === "now" ? undefined : column.default);
  for (const table of tables) {
    for (const row of rows.get(table.ref) ?? []) {
      typed.set(row, new Set(Object.keys(row)));
      for (const column of table.columns) {
        if (row[column.ref] !== undefined) continue;
        if (column.rules?.["formula"] === undefined && column.rules?.["copy"] === undefined && defaults(column) !== undefined) row[column.ref] = defaults(column)!;
      }
    }
  }
  const ruled = new Map(tables.map((t) => [t.ref, t.columns.filter((c) => ["copy", "rollup", "linkBy", "band", "formula"].some((rule) => c.rules?.[rule] !== undefined))]));
  for (let pass = 0; pass < 12; pass += 1) {
    let moved = false;
    const set = (row: Row, column: string, next: Cell) => {
      if ((row[column] ?? null) === next) return;
      row[column] = next;
      moved = true;
    };
    /** The rows of a table by the row they point at, looked up once a pass. */
    const byParent = new Map<string, Map<string, Row[]>>();
    const childrenOf = (from: string, via: string, label: string | undefined): Row[] => {
      if (label === undefined) return [];
      const key = `${from}/${via}`;
      let index = byParent.get(key);
      if (index === undefined) {
        index = new Map();
        for (const child of rows.get(from) ?? []) {
          const to = linked(child[via]);
          if (to !== null) index.set(to, [...(index.get(to) ?? []), child]);
        }
        byParent.set(key, index);
      }
      return index.get(label) ?? [];
    };
    for (const table of tables) {
      for (const row of rows.get(table.ref) ?? []) {
        for (const column of ruled.get(table.ref)!) {
          const rules = column.rules ?? {};
          const said = typed.get(row)!.has(column.ref);
          if (rules["copy"] !== undefined && !said) {
            const { via, from } = rules["copy"] as { via: string; from: string };
            const parent = linked(row[via]);
            if (parent !== null) {
              const source = byLabel.get(parent);
              if (source === undefined) throw new Error(`${table.ref}.${via} names "${parent}", and no row is labelled so`);
              set(row, column.ref, source[from] ?? null);
            }
          }
          if (rules["rollup"] !== undefined) {
            const rule = rules["rollup"] as Rollup;
            const mine = childrenOf(rule.from, rule.via, row["@label"]).filter((child) => (rule.where === undefined || child[rule.where.column] === rule.where.eq));
            set(row, column.ref, rule.count === true ? mine.length : cents(mine.reduce((sum, child) => sum + Number(child[rule.sum!] ?? 0), 0)));
          }
          if (rules["linkBy"] !== undefined) {
            const rule = rules["linkBy"] as { table: string; on: { column: string; equals: string }[] };
            const found = (rows.get(rule.table) ?? []).find((other) => rule.on.every((o) => (row[o.equals] ?? null) !== null && other[o.column] === row[o.equals]));
            if (found !== undefined && found["@label"] === undefined) throw new Error(`a row of ${rule.table} is linked to and has no label`);
            set(row, column.ref, found === undefined ? null : link(found["@label"]!));
          }
          if (rules["band"] !== undefined) {
            const rule = rules["band"] as Band;
            const at = row[rule.value];
            const fits = (rows.get(rule.table) ?? [])
              .filter((step) => (rule.scope ?? []).every((s) => (step[s.column] ?? null) !== null && step[s.column] === row[s.equals]))
              .filter((step) => typeof at === "number" && Number(step[rule.min]) <= at)
              .sort((a, b) => Number(b[rule.min]) - Number(a[rule.min]))[0];
            set(row, column.ref, fits === undefined ? null : link(fits["@label"]!));
          }
          if (rules["formula"] !== undefined) set(row, column.ref, value(rules["formula"] as Expr, row));
        }
      }
    }
    if (!moved) return;
  }
  throw new Error("the sample's worked-out columns never settle");
}
