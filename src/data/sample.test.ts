/**
 * The sample, the PostgreSQL files and the manifest agree, and the sample is a studio that could exist.
 *
 * Adminium writes sample rows as history, with no rule judging them, so what a person's write would have had to meet is
 * checked here: every required column said, every value one its column takes, and the studio's own rules on the rows.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { parseManifest, sampleBundleIssues, sampleBundleSchema } from "@adminiumjs/manifest";
import { describe, expect, it } from "vitest";

import { TABLES } from "../manifest/tables.ts";
import { TAKES_A_PLACE } from "../manifest/tables/bookings.ts";
import { buildSample, samplePeople, sampleRows, SAMPLE_FILE } from "./sample.ts";
import { schemaSql, seedSql, type ManifestTables } from "./sample-sql.ts";
import type { Row } from "./worked.ts";

const root = join(import.meta.dirname, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const raw = JSON.parse(read("manifest.json")) as ManifestTables & { roles: { key: string }[] };
const bundle = buildSample();
const rows = sampleRows();
const all = (ref: string): Row[] => rows.get(ref) ?? [];
const byLabel = new Map([...rows.values()].flat().filter((r) => r["@label"] !== undefined).map((r) => [`→${r["@label"]!}`, r]));
const cents = (v: unknown) => Math.round(Number(v) * 100);

describe("the files are fresh", () => {
  it("the bundle, schema.sql and seed.sql are what `npm run sample` writes", () => {
    expect(read(SAMPLE_FILE) === `${JSON.stringify(bundle)}\n`).toBe(true);
    expect(read("db/schema.sql") === schemaSql(raw)).toBe(true);
    expect(read("db/seed.sql") === seedSql(bundle, raw)).toBe(true);
  });
});

describe("Adminium would add it", () => {
  it("passes the checks Adminium runs on an add", () => {
    expect(sampleBundleIssues(sampleBundleSchema.parse(bundle), parseManifest(raw))).toEqual([]);
  });

  it("says every column a person's write must say, and only values its column takes", () => {
    const problems: string[] = [];
    for (const [ref, list] of rows) {
      const table = TABLES.find((t) => t.ref === ref)!;
      list.forEach((row, i) => {
        for (const c of table.columns) {
          const worked = ["code", "sequence", "format", "secondFactor"].some((k) => c.rules?.[k] !== undefined);
          const v = row[c.ref];
          if (c.role === undefined && c.nullable !== true && c.default === undefined && !worked && (v === undefined || v === null)) problems.push(`${ref}[${String(i)}].${c.ref} is required`);
          if (c.type === "enum" && typeof v === "string" && !(c.enum ?? []).includes(v)) problems.push(`${ref}[${String(i)}].${c.ref}: "${v}"`);
          if (c.type === "text" && typeof v === "string" && c.maxLength !== undefined && v.length > c.maxLength) problems.push(`${ref}[${String(i)}].${c.ref} is too long`);
          const when = c.rules?.["requiredWhen"] as { column: string; in: unknown[] } | undefined;
          if (when !== undefined && when.in.includes(row[when.column]) && (v === undefined || v === null)) problems.push(`${ref}[${String(i)}].${c.ref} is required here`);
        }
        for (const set of table.unique ?? []) {
          const key = set.map((c) => row[c] ?? null);
          if (key.includes(null)) continue;
          if (list.findIndex((other) => set.every((c, k) => (other[c] ?? null) === key[k])) !== i) problems.push(`${ref}[${String(i)}] repeats (${set.join(", ")})`);
        }
      });
    }
    expect(problems).toEqual([]);
  });

  it("names only its own sample people, each with a role of the app", () => {
    const roles = new Set(raw.roles.map((r) => r.key));
    for (const p of samplePeople()) expect(roles.has(p.role), p.key).toBe(true);
  });

  it("queues no e-mail, writes to example addresses only, and holds nothing about anybody's health", () => {
    expect(all("outbox")).toEqual([]);
    expect(read(SAMPLE_FILE)).not.toMatch(/@(?!example\.com"|hafenlicht\.example"|ref|day|week|time|label|person)[a-z0-9.-]+\.[a-z]{2,}"/);
    expect(read("src/data/studio.json")).not.toMatch(/pregnan|injur|illness|diagnos|surgery|asthma/i);
  });
});

describe("the rows keep the studio's rules", () => {
  it("no class holds more people than it has places, and no two people share a spot", () => {
    for (const s of all("sessions")) expect(Number(s["booked"]), String(s["@label"])).toBeLessThanOrEqual(Number(s["places"]));
  });

  it("no instructor teaches two classes at once", () => {
    const busy = all("sessions").filter((s) => s["state"] !== "cancelled").sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"])));
    const last = new Map<string, Row>();
    for (const s of busy) {
      const before = last.get(String(s["instructor_id"]));
      if (before !== undefined) expect(String(before["ends_at"]) <= String(s["starts_at"]), `${String(before["@label"])} / ${String(s["@label"])}`).toBe(true);
      last.set(String(s["instructor_id"]), s);
    }
  });

  it("no room holds two classes at once", () => {
    const last = new Map<string, Row>();
    for (const s of all("sessions").filter((x) => x["state"] !== "cancelled").sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"])))) {
      const before = last.get(String(s["room_id"]));
      if (before !== undefined) expect(String(before["ends_at"]) <= String(s["starts_at"]), String(s["@label"])).toBe(true);
      last.set(String(s["room_id"]), s);
    }
  });

  it("a membership's booking names the member's own membership; a guardian's child is booked by the guardian", () => {
    for (const b of all("bookings")) {
      if (b["way"] !== "membership") continue;
      const m = byLabel.get(String(b["membership_id"]));
      expect(m?.["person_id"], String(b["@label"])).toBe(b["person_id"]);
    }
    const guardians = new Map(all("guardian_links").map((l) => [l["child_id"], l["guardian_id"]]));
    for (const m of all("memberships")) if (m["payer_id"] !== undefined) expect(guardians.get(m["person_id"]!)).toBe(m["payer_id"]);
  });

  it("a mark and a flat fee are for a membership's booking alone", () => {
    for (const ref of ["strikes", "fees"]) for (const row of all(ref)) expect(byLabel.get(String(row["booking_id"]))!["way"], ref).toBe("membership");
  });

  it("somebody who came, and nobody else, was let in", () => {
    for (const b of all("bookings")) expect(b["state"] === "attended", String(b["@label"])).toBe((b["came_at"] ?? null) !== null);
    for (const b of all("bookings")) expect(b["holds_place"]).toBe(TAKES_A_PLACE.includes(String(b["state"])) ? 1 : 0);
  });

  it("what is paid is what was asked: no order, period, fee or single class is over- or underpaid", () => {
    for (const o of all("orders")) expect(o["state"] === "lapsed" ? cents(o["paid"]) : cents(o["due"]), String(o["@label"])).toBe(0);
    for (const f of all("fees")) expect(cents(f["due"]), String(f["@label"])).toBe(f["state"] === "paid" ? 0 : cents(f["amount"]));
    const unpaid = all("bookings").filter((b) => cents(b["due"]) > 0);
    // One private whose pay link is still open.
    expect(unpaid.map((b) => [b["way"], b["channel"], b["pay_open"], cents(b["due"])])).toEqual([["single", "desk", 1, 7500]]);
  });

  it("a withdrawal keeps the classes used and gives back the rest", () => {
    for (const w of all("withdrawals")) {
      const order = byLabel.get(String(w["order_id"]))!;
      expect([cents(w["kept"]), cents(w["refund"])]).toEqual([cents(order["kept"]), cents(order["refund"])]);
      expect(cents(w["kept"]) + cents(w["refund"])).toBe(cents(order["total"]));
    }
  });

  it("every payment by hand is a bank transfer, a terminal's, or the till's with its number", () => {
    const byHand = all("payments").filter((p) => p["method"] !== "online");
    expect(byHand.map((p) => [p["method"], p["till_receipt"] ?? null]).sort()).toEqual([["bank", null], ["terminal", null], ["till", "0417"]]);
  });

  it("pays an instructor by their rule: base and heads, a step of a table, or nothing for payroll and for no rule", () => {
    const pay = (id: string) => byLabel.get(`→session:${id}`)!["pay"] ?? null;
    // Ole: €28 and €2 a head above six, nine people.
    expect(pay("s0901-0700-ref")).toBe(34);
    // Sophie, by her table: twelve people.
    expect(pay("s1013-1900-alster")).toBe(38);
    for (const s of all("sessions")) if (s["instructor_id"] === "→instructor:amira" || s["instructor_id"] === "→instructor:felix") expect([s["pay"] ?? null, s["pays_line"]]).toEqual([null, 0]);
    expect(all("sessions").some((s) => s["pay_missing"] === 1)).toBe(true);
  });
});
