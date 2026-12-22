/**
 * The manager's morning: one e-mail at 07:00 with what waits at their locations. Counts, classes and plans: never a
 * person's name, a reason or an amount somebody owes. Each reader's own reach decides what is counted.
 */
import { BRAND, fillMarks } from "./emails.ts";
import { l, LOCALES, type Tag } from "./labels.ts";
import { MAIL_WORDS } from "./mail-words/index.ts";
import { MANAGER } from "./role-keys.ts";

export const DIGEST_TEMPLATE = "fitness-manager-day";
type Word = Record<string, unknown>;
const is = (field: string, right: unknown) => ({ left: { field }, op: "is", right });

const SECTIONS: { key: "today" | "lapsed" | "fees" | "owed"; section: Word; row: Word }[] = [
  { key: "today", section: { table: "sessions", where: [is("state", "planned"), { left: { field: "starts_at" }, op: "within_next", right: { amount: 1, unit: "days" } }], orderBy: { column: "starts_at" }, limit: 30 }, row: { title: "{{row.title}}", meta: "{{row.starts_at}}" } },
  { key: "lapsed", section: { table: "memberships", where: [is("status", "past_due")], orderBy: { column: "paid_through" }, limit: 10 }, row: { title: "{{row.status.label}}", meta: "{{row.paid_through}}" } },
  { key: "fees", section: { table: "fees", where: [is("state", "waiting"), is("still_charged", 1)], orderBy: { column: "waive_until" }, limit: 10 }, row: { title: "{{row.title}}", meta: "{{row.waive_until}}" } },
  { key: "owed", section: { table: "owed", where: [is("state", "unpaid")], orderBy: { column: "created_at" }, limit: 10 }, row: { title: "{{row.ref}}", meta: "{{row.created_at.date}}" } },
];

export function digestTemplate() {
  const content = (tag: Tag) => {
    const w = MAIL_WORDS[tag].digest;
    return {
      subject: fillMarks(w.s, {}),
      preheader: w.p,
      blocks: [
        { block: "email.heading", id: "heading", data: { text: w.h } },
        ...SECTIONS.flatMap(({ key, row }) => [
          { block: "email.text", id: `count-${key}`, data: { paras: [w[key].replace("{C}", `{{count.${key}}}`)] } },
          { block: "email.rows", id: `rows-${key}`, data: { section: key, row, empty: w.none } },
        ]),
      ],
    };
  };
  return { key: DIGEST_TEMPLATE, name: l("The manager's morning"), brand: BRAND, locales: Object.fromEntries(LOCALES.map((tag) => [tag, content(tag)])) };
}

/** A rule the owner can switch off, or send to more roles. */
export const AUTOMATIONS = [
  {
    key: "manager-day",
    name: l("The manager's morning"),
    enabled: true,
    trigger: { kind: "schedule", schedule: { kind: "daily", time: "07:00" } },
    graph: {
      version: 1,
      nodes: [
        { id: "t", kind: "trigger", title: "Each morning" },
        { id: "sum", kind: "action", title: "What waits today", action: { kind: "digest", templateKey: DIGEST_TEMPLATE, to: { roles: [MANAGER] }, sections: SECTIONS.map(({ key, section }) => ({ key, reach: "readable", ...section })) } },
      ],
    },
  },
];
