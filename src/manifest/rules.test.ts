/** The rules of the app that a reader of the manifest would miss if they went. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { buildManifest } from "./build.ts";
import { MAIL_KINDS } from "./mail-kinds.ts";
import { PENDING } from "./pending.ts";

interface Entry { table: string; name?: string; methods: string[]; select: string[]; writable?: string[]; filters?: { column: string; op: string; value?: unknown }[]; claimedBy?: unknown; claim?: unknown; visibleWith?: unknown; family?: boolean; level?: string }
const manifest = buildManifest() as { publicAccess: Entry[]; requiredSchema: { tables: { ref: string; columns: { ref: string; enum?: string[] }[]; states?: { moves: Record<string, unknown[]> } }[] } };
const table = (ref: string) => manifest.requiredSchema.tables.find((t) => t.ref === ref)!;
const OPEN = manifest.publicAccess.filter((e) => e.claimedBy === undefined && e.claim === undefined && e.visibleWith === undefined);

describe("what a page may do", () => {
  it("writes a withdrawal, a member's own details, a signature, and an order's yes and its one pack: nothing that says who paid, what is left or how old somebody is", () => {
    const writes = manifest.publicAccess.filter((e) => e.methods.some((m) => m !== "GET"));
    expect(writes.map((e) => [e.table, e.methods, [...(e.writable ?? [])].sort()])).toEqual([
      ["withdrawal_notices", ["POST"], ["client_key", "email", "language", "name", "order_ref", "scope", "which"]],
      ["sign_ups", ["POST"], ["email", "language"]],
      ["people", ["PATCH"], ["home_location_id", "language", "name", "phone", "reminders", "texts_ok"]],
      ["rule_signatures", ["GET", "POST"], ["rules_id", "typed_name"]],
      ["orders", ["POST"], ["client_key", "early_use", "knows_used_up", "legal_version"]],
      ["orders", ["POST"], ["child_pack_id", "client_key", "early_use", "knows_used_up", "legal_version"]],
      ["orders", ["PATCH"], ["early_use", "knows_used_up", "legal_version"]],
    ]);
  });
  it("shows a visitor no private and no children's class, and never who is in one", () => {
    const timetable = OPEN.filter((e) => e.table === "sessions");
    expect(timetable.filter((e) => e.family !== true).map((e) => e.filters)).toEqual([expect.arrayContaining([{ column: "kind", op: "eq", value: "class" }])]);
    // A children's class: only for somebody a guardian link joins to somebody, signed in with a proved mailbox.
    expect(timetable.filter((e) => e.family === true)).toMatchObject([{ level: "verified", methods: ["GET"] }]);
    for (const t of ["bookings", "waiting_list", "people", "strikes", "fees", "notes", "orders", "guardian_links"]) expect(OPEN.map((e) => e.table), t).not.toContain(t);
  });
  it("never serves a pass, a pay figure, a payee or a date of birth", () => {
    // But a child's day of birth to the guardian who follows them, and a person's own.
    for (const e of manifest.publicAccess.filter((x) => x.name !== "child")) for (const c of e.select) expect(/^(pass_code|pay(_(?!until$).*)?|pays_line|payee.*|born_on|staff_note)$/.test(c), `${e.table}.${c}`).toBe(false);
  });
});

describe("money", () => {
  it("has no cash, anywhere", () => {
    expect(table("payments").columns.find((c) => c.ref === "method")!.enum).toEqual(["online", "bank", "till", "card"]);
  });
  it("keeps a cancelled class cancelled, and a settled one settled", () => {
    expect(table("sessions").states!.moves).toMatchObject({ cancelled: [], settled: [] });
  });
});

describe("what waits for Adminium", () => {
  it("says what the app does until then, once each", () => {
    expect(new Set(PENDING.map((p) => p.id)).size).toBe(PENDING.length);
    for (const p of PENDING) expect(p.untilThen.length, p.id).toBeGreaterThan(10);
  });
});

describe("room to grow", () => {
  it("stays well inside Adminium's limits: 128 public entries, 64 kinds of e-mail", () => {
    expect(manifest.publicAccess.length).toBeLessThanOrEqual(64);
    expect(Object.keys(MAIL_KINDS).length).toBeLessThanOrEqual(56);
  });
  it("asks each page's form only for columns its table has", () => {
    interface Page { ref: string; bindings?: { rows?: string }; config?: { form?: { sections: { fields: { column?: string }[] }[] } } }
    for (const page of (manifest as unknown as { pages: Page[] }).pages) {
      const columns = new Set(table(page.bindings?.rows ?? "settings").columns.map((c) => c.ref));
      for (const field of (page.config?.form?.sections ?? []).flatMap((section) => section.fields)) if (field.column !== undefined) expect(columns, page.ref).toContain(field.column);
    }
  });
  it("names no plan, ticket or colleague in a public file", () => {
    const text = readFileSync(join(import.meta.dirname, "..", "..", "manifest.json"), "utf8");
    expect(text).not.toMatch(/\bplan 9\d\b|\bSA\d+\b|\bLA\d+\b|workplan/);
  });
});
