/**
 * The column makers every table module uses, and the table type.
 *
 * Money is `money`; instants are `timestamptz` and read on the studio's clock;
 * a weekly time is `HH:MM` text, because a weekly rule is not an instant.
 * Every label goes through `l()`, so a word with no translation is reported
 * when the manifest is written.
 */
import { l, type Labels } from "./labels.ts";

export type Tone = "pos" | "warn" | "danger" | "info" | "neutral" | "accent";

export interface Column {
  ref: string;
  type: "int" | "text" | "money" | "decimal" | "bool" | "enum" | "date" | "timestamptz" | "fk" | "json";
  role?: "pk" | "created_at";
  semantic?: "name" | "email" | "image" | "money";
  nullable?: true;
  enum?: string[];
  references?: string;
  default?: string | number | boolean;
  maxLength?: number;
  scale?: number | "currency";
  unique?: true;
  rules?: Record<string, unknown>;
  label?: Labels;
}

export interface Table {
  ref: string;
  label: Labels;
  labelPlural: Labels;
  keyField?: string;
  /** The part of the app the table belongs to (`modules.ts`); none = always there. */
  module?: string;
  /** Sets of columns that together name one row. */
  unique?: string[][];
  /** What the table's rows hand to an add-on's ledger, and when. */
  postings?: Record<string, unknown>[];
  /** The life of a row: the moves its state may make, and the ones Adminium makes by itself. */
  states?: Record<string, unknown>;
  /** The law makes the studio keep these rows: an erasure leaves them as they are. */
  keep?: { law: "tax" | "health" | "contract" | "safety" };
  /** Whose rows are whose, for a role's own rows (`belongs.ts`). */
  belongs?: unknown[];
  /** How much of a pool a row takes (a booking takes a place in its class). */
  capacity?: Record<string, unknown>;
  /** What a row takes for a time (a class takes its instructor). */
  occupies?: Record<string, unknown>;
  /** Classes made from the weekly slots, and kept in step with them. */
  timetable?: Record<string, unknown>;
  /** A place booked by what its person holds. */
  book?: Record<string, unknown>;
  /** Kept apart from everything made of rows: health answers, a proof. */
  special?: Record<string, unknown>;
  /** What a code or a pack takes off (Offers). */
  adjust?: Record<string, unknown>;
  columns: Column[];
}

export const id: Column = { ref: "id", type: "int", role: "pk" };
export const createdAt: Column = { ref: "created_at", type: "timestamptz", role: "created_at", default: "now", label: l("Created") };

/** A screen's per-action key: a retried create finds the row the first try saved. Kept hashed, so longer than what is sent. */
export const clientKey: Column = { ref: "client_key", type: "text", maxLength: 64, nullable: true, unique: true, label: l("Action key") };

export const opt = { nullable: true } as const;

export function text(ref: string, maxLength: number, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", maxLength, label: l(label), ...more };
}
export function int(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "int", label: l(label), ...more };
}
export function bool(ref: string, label: string, value: boolean, more: Partial<Column> = {}): Column {
  return { ref, type: "bool", default: value, label: l(label), ...more };
}
export function money(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "money", label: l(label), ...more };
}
export function decimal(ref: string, label: string, scale: number, more: Partial<Column> = {}): Column {
  return { ref, type: "decimal", scale, label: l(label), ...more };
}
export function fk(ref: string, references: string, label: string, nullable = false, more: Partial<Column> = {}): Column {
  return { ref, type: "fk", references, label: l(label), ...(nullable ? opt : {}), ...more };
}
export function date(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "date", label: l(label), ...more };
}
export function at(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "timestamptz", label: l(label), ...more };
}

/** An enum whose values read as words, with the tone each shows in. */
export function choice(
  ref: string,
  label: string,
  values: Record<string, string>,
  more: Partial<Column> & { tones?: Record<string, Tone> } = {},
): Column {
  const { tones, rules, ...rest } = more;
  return {
    ref,
    type: "enum",
    enum: Object.keys(values),
    label: l(label),
    ...rest,
    rules: {
      ...rules,
      enumLabels: {
        labels: Object.fromEntries(Object.entries(values).map(([value, word]) => [value, l(word)])),
        ...(tones === undefined ? {} : { tones }),
      },
    },
  };
}

/** `HH:MM` on the studio's clock. */
export function hhmm(ref: string, label: string, nullable = false): Column {
  return { ref, type: "text", maxLength: 5, label: l(label), ...(nullable ? opt : {}), rules: { validation: { minLength: 5, maxLength: 5 } } };
}

export const WEEKDAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };

/** Stamped with the moment `column` becomes one of `values`. */
export const stampNow = (column: string, values: (string | number | boolean)[]) => ({ stamp: { set: "now", on: { column, values } } });
/** Stamped with who is signed in, on create. */
export const stampWho = { stamp: { set: "user-name", on: "create" } };

/** A setting's column, as a rule names it. */
export const setting = (column: string) => ({ table: "settings", column });

/** The law makes the studio keep its money records for the tax years. */
export const KEPT_FOR_TAX = { law: "tax" } as const;
/** A contract's record: what was sold, to whom, under which terms. */
export const KEPT_FOR_CONTRACT = { law: "contract" } as const;

export function table(ref: string, singular: string, plural: string, columns: Column[], more: Partial<Table> = {}): Table {
  return { ref, label: l(singular), labelPlural: l(plural), columns, ...more };
}

/** One picture, uploaded in Adminium and shown to everybody: up to 5 MB, as large as Adminium serves to a visitor. */
export const picture = (ref: string, label: string): Column => text(ref, 500, label, { ...opt, semantic: "image", rules: { file: { accept: ["png", "jpeg", "webp", "gif"], maxBytes: 5_242_880 } } });

/** A value copied from the row a link points at, when the row is written. */
export const copied = (via: string, from: string) => ({ copy: { via, from } });
/** The same, kept in step when that row changes. */
export const followed = (via: string, from: string) => ({ copy: { via, from, mode: "always", follow: true } });
/** Money an add-on decides: written by Adminium with its answer, nobody else. */
export function reduction(ref: string, label: string): Column {
  return { ref, type: "decimal", scale: "currency", nullable: true, label: l(label) };
}
/** A link into an add-on's table. */
export function addOnLink(ref: string, addOn: string, table: string, label: string): Column {
  return { ref, type: "int", nullable: true, label: l(label), rules: { addOnLink: { addOn, table } } };
}
/** Free text with no limit of its own. */
export function longText(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", label: l(label), nullable: true, ...more };
}
/** The Adminium sign-in of a member of staff. */
export function staffUser(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", maxLength: 64, label: l(label), ...more, rules: { staff: true, ...more.rules } };
}
/** 1 or 0, worked out. */
export function flag(ref: string, label: string, condition: Record<string, unknown>): Column {
  return { ref, type: "int", default: 0, label: l(label), rules: { formula: { if: [condition, 1, 0] } } };
}
