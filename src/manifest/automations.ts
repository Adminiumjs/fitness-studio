/**
 * One rule: a flat fee whose booking no longer charges it is waived. A late cancel may be excused, its place taken by
 * somebody else, or the class called off, after the fee was made. Nobody pays such a fee meanwhile (`memberships.ts`), and
 * no pay link goes out for it (`states.ts`); this puts the word "Waived" on it. A payment on its way is let land first.
 */
import { l } from "./labels.ts";

const node = (id: string, kind: string, title: string, more: Record<string, unknown> = {}) => ({ id, kind, title: l(title), ...more });
const is = (field: string, op: "is" | "is_not", right: string | number) => ({ left: { field }, op, right });

export const AUTOMATIONS = [
  {
    key: "fee-let-go",
    name: l("A booking stops charging its flat fee: the fee is waived"),
    description: l("Every five minutes. A late cancel that was excused or filled again, or a class the studio called off, leaves no fee."),
    enabled: true,
    trigger: { kind: "schedule", schedule: { kind: "interval", everyMinutes: "5" }, forEach: { table: "fees", where: [is("still_charged", "is", 0), is("state", "is_not", "paid"), is("state", "is_not", "waived"), is("state", "is_not", "refunded")], once: false } },
    graph: {
      version: 1,
      nodes: [node("t", "trigger", "Every five minutes"), node("waive", "action", "Waive the fee", { action: { kind: "record.update", values: { state: "waived" } } })],
    },
  },
];
