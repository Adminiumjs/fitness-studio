/**
 * Two rules that keep a flat fee in step with its booking, every five minutes.
 *
 *   let go       the booking no longer charges it, and can't come back by itself: a late cancel was excused, its place taken by
 *                somebody else, the class called off, or somebody who took it back came. The fee is waived. One whose person is
 *                booked again is left alone: they may still cancel late, or stay away.
 *   asked again  the booking charges it after all. Only a fee that was let go here comes back; one that staff waived does not.
 *
 * There is one fee a booking. Nobody pays one its booking doesn't charge (`memberships.ts`), and no pay link goes out for it
 * (`states.ts`). A payment on its way is let land first.
 */
import { l } from "./labels.ts";

const node = (id: string, kind: string, title: string, more: Record<string, unknown> = {}) => ({ id, kind, title: l(title), ...more });
const is = (field: string, op: "is" | "is_not", right: string | number) => ({ left: { field }, op, right });
/** Every five minutes, each fee that is as `where` says. */
const every = (where: Record<string, unknown>[]) => ({ kind: "schedule", schedule: { kind: "interval", everyMinutes: "5" }, forEach: { table: "fees", where, once: false } });
const set = (title: string, values: Record<string, string>) => ({ version: 1, nodes: [node("t", "trigger", "Every five minutes"), node("waive", "action", title, { action: { kind: "record.update", values } })] });

export const FEE_LET_GO = [
  {
    key: "fee-let-go",
    name: l("A booking stops charging its flat fee: the fee is waived"),
    description: l("Every five minutes. A late cancel that was excused or filled again, or a class the studio called off, leaves no fee."),
    enabled: true,
    trigger: every([is("still_charged", "is", 0), is("booked_again", "is_not", 1), is("state", "is_not", "paid"), is("state", "is_not", "waived"), is("state", "is_not", "refunded")]),
    graph: set("Waive the fee", { state: "waived", let_go: "1" }),
  },
  {
    key: "fee-asked-again",
    name: l("A booking charges its flat fee again: the fee counts again"),
    description: l("Every five minutes. Somebody took a late cancel back and cancelled late again. A fee that staff waived stays waived."),
    enabled: true,
    trigger: every([is("still_charged", "is", 1), is("state", "is", "waived"), is("let_go", "is", 1)]),
    graph: set("Ask for the fee again", { state: "waiting", let_go: "0" }),
  },
];
