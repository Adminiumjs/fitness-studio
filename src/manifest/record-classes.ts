/**
 * What the studio keeps, and for how long. Adminium sweeps each class; the owner may change a period, never what happens
 * at its end. Money is kept for the tax years.
 */
import { HELD_BY } from "./health.ts";
import { l } from "./labels.ts";

const cls = (key: string, label: string, tables: Record<string, string>, keep: { n: number; unit: "days" | "months" | "years"; from: string }, more: Record<string, unknown> = {}) => ({
  key,
  label: l(label),
  tables: Object.keys(tables),
  person: tables,
  keep: { n: keep.n, unit: keep.unit, from: [keep.from] },
  then: "delete",
  ...more,
});

export const RECORD_CLASSES = [
  // Thirty days after the last membership, pack or class, or after it was written if that is later.
  { ...cls("notes", "Notes about members", { notes: "person_id" }, { n: 30, unit: "days", from: "created_at" }), keep: { n: 30, unit: "days", from: ["created_at"], while: HELD_BY } },
  cls("sign-ins", "Sign-ins asked for", { sign_ups: "person_id" }, { n: 30, unit: "days", from: "created_at" }),
  cls("waiting-lists", "Waiting lists", { waiting_list: "person_id" }, { n: 1, unit: "years", from: "joined_at" }),
  cls("marks", "Marks for late cancels and missed classes", { strikes: "person_id" }, { n: 1, unit: "years", from: "created_at" }),
  cls("mail", "E-mails sent", { outbox: "person_id" }, { n: 1, unit: "years", from: "created_at" }),
  // A line has no day of its own: it goes with its order's, and before it, or the order would stay for good.
  { ...cls("order-lines", "What was in an order", { order_lines: "for_person_id" }, { n: 10, unit: "years", from: "created_at" }, { law: "tax" }), keep: { n: 10, unit: "years", from: ["order_id", "created_at"] } },
  cls("money", "Orders and withdrawals", { orders: "person_id", withdrawals: "person_id" }, { n: 10, unit: "years", from: "created_at" }, { law: "tax" }),
];
