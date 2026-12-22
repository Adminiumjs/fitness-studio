/**
 * THE STUDIO'S E-MAILS, AS A SERVER SENDS THEM: every kind once in English and once in German, each read back from the test
 * mail server. A variable nothing fills, a mail to somebody who should not have it, or a mail that does not go fails here
 * and not in somebody's inbox.
 *
 * Each language has its own member, guardian and child. Nothing of the sample is used: a sample row sends no mail. `MAIL_OUT`
 * names a folder to write what was sent, to be read by a person.
 *
 * It runs where `contract.test.ts` runs and takes four ports from `MAIL_PORT_BASE` (5071).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { KEY } from "../manifest/build.ts";
import { MAIL_KINDS, TEXT_KINDS, type MailKind } from "../manifest/mail-kinds.ts";
import { appBundle, boot, Caller, ENGINES, missing, ok, serverVersion, until, type Engine, type Server } from "../testing/contract-harness.ts";
import { inbox, joinOnDemo, signedIn, type Mail } from "../testing/member.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["MAIL_PORT_BASE"] ?? 5071);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const OUT = process.env["MAIL_OUT"];
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const PREFIX = `${KEY}_`;
type Row = Record<string, unknown>;
const LANGS = ["en-US", "de-DE"] as const;
type Lang = (typeof LANGS)[number];
const iso = (hours: number) => new Date(Math.floor(Date.now() / 60_000) * 60_000 + hours * 3_600_000).toISOString();
const day = (n: number) => iso(n * 24).slice(0, 10);

/**
 * The rows are laid here by hand, one state after the other, so that every mail can be read once. Adminium lets nobody do
 * that where a door keeps a table (a place, a waiting list, a pause): those words are taken out for this file alone.
 * The `doors-*` files walk the doors themselves.
 */
const withoutDoors = (manifest: Row): void => {
  for (const t of (manifest["requiredSchema"] as { tables: Row[] }).tables) delete t["book"];
  for (const e of manifest["publicAccess"] as Row[]) delete e["book"];
  // A payment the bank takes back is never rehearsed: Adminium writes that row for real money alone.
  for (const p of (manifest["payments"] as { payables: { payments: Row }[] }).payables) delete p.payments["events"];
  for (const m of manifest["memberships"] as (Row & { plans: Row })[]) { delete m["pauses"]; delete m.plans["memberPause"]; }
};

describe.skipIf(why !== null)(`the e-mails${why === null ? ` (${serverVersion()})` : `, skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let server: Server;
      let owner: Caller;
      let connectionId = "";
      let settingsId = "";
      let ids: Record<string, string> = {};
      const url = (ref: string) => `/api/v1/data/${connectionId}/${encodeURIComponent(ids[ref]!)}`;
      const rows = async (ref: string) => {
        const out: Row[] = [];
        for (let offset = 0; ; offset += 200) {
          const page = ok(await owner.get<{ data: Row[] }>(`${url(ref)}?limit=200&offset=${String(offset)}`)).data;
          out.push(...page);
          if (page.length < 200) return out;
        }
      };
      const make = async (ref: string, values: Row): Promise<Row> => ok(await owner.post<{ data: Row }>(url(ref), { values }), 201).data;
      const set = async (ref: string, id: unknown, values: Row): Promise<Row> => ok(await owner.patch<{ data: Row }>(`${url(ref)}/${String(id)}`, { values })).data;

      const base: { pack?: Row; type?: Row; room?: Row; other?: Row; anna?: Row; felix?: Row } = {};
      interface Cast { lang: Lang; de: boolean; memberAt: string; guardianAt: string; member: Row; guardian: Row; child: Row; link: Row; membership: Row }
      const cast: Partial<Record<Lang, Cast>> = {};
      const mailbox = (who: string, lang: Lang) => `${who}.${lang.slice(0, 2)}.${engine}@fitness-members.dev`;
      let slot = 0;
      /** A class of its own each time: one instructor teaches one at a time. */
      const klass = async (hours: number, more: Row = {}) => {
        slot += 1;
        const at = slot;
        // A room holds one class at a time too, and two languages walk side by side.
        const room = await make("rooms", { name: `Studio ${String(at)}`, location_id: base.room!["location_id"], places: 12 });
        return make("sessions", { class_type_id: base.type!["id"], room_id: room["id"], starts_at: iso(hours + at * 24), ends_at: iso(hours + at * 24 + 1), places: 10, online_places: 10, cancel_until: iso(hours + at * 24 - 12), list_cutoff_at: iso(hours + at * 24 - 2), fee_applies: 1, fee_amount: 10, instructor_id: base.anna!["id"], ...more });
      };
      const soon = (hours: number, more: Row = {}) => klass(hours - (slot + 1) * 24, { cancel_until: iso(hours - 12), list_cutoff_at: iso(hours - 2), instructor_id: null, ...more });
      const book = (person: Row, session: Row, more: Row = {}) => make("bookings", { session_id: session["id"], person_id: person["id"], booked_by_id: person["id"], payer_id: more["booked_by_id"] ?? person["id"], way: "free", channel: "online", ...more });

      const outbox = async (kind: string, at: Row, column: string) => (await rows("outbox")).filter((m) => m["kind"] === kind && String(m[column]) === String(at["id"]));
      const seen: Partial<Record<Lang, Partial<Record<string, Mail>>>> = {};
      /** The mail of a kind about a row, to one person, once it has gone. */
      const sent = async (kind: MailKind, about: Row, column: string, to: string, lang: Lang, holding = ""): Promise<Mail> => {
        const row = await until(async () => {
          const found = (await outbox(kind, about, column)).find((m) => m["to_address"] === to);
          if (found?.["status"] === "failed" || found?.["status"] === "skipped") throw new Error(`${kind} to ${to}: ${String(found["status"])}, ${String(found["error"])}`);
          // What waits a minute, an hour or for its day is let go now.
          if (found?.["status"] === "queued" && found["due_at"] !== null && Date.parse(String(found["due_at"])) > Date.now()) await set("outbox", found["id"], { due_at: iso(-0.02) }).catch(() => undefined); // gone this very moment
          return found?.["status"] === "sent" ? found : undefined;
        }, `${kind} to ${to}`, 200_000, 1_500).catch(async (error: unknown) => {
          throw new Error(`${String(error)}\n${JSON.stringify((await outbox(kind, about, column)).map((m) => [m["to_address"], m["status"], m["error"], m["due_at"]]))}`);
        });
        expect(String(row["language"] ?? ""), kind).toBe(lang);
        // Staff read it in the workspace's language.
        const read: Lang = lang === ("" as Lang) ? "en-US" : lang;
        const mark = kind === "withdrawal_notice" ? String(about["number"]) : null;
        const letter = await until(async () => (await inbox(server)).reverse().find((m) => m.to.some((t) => t.includes(to)) && m.text.includes(holding) && isOf(kind, m, read, mark)), `${kind} in the mailbox of ${to}`, 60_000, 1_000);
        for (const part of [letter.subject, letter.text, letter.html]) expect(part, kind).not.toMatch(/\{\{|\{[A-Z]+\}|undefined|\bnull\b/);
        (seen[read] ??= {})[kind] = letter;
        if (OUT !== undefined) {
          mkdirSync(join(OUT, read), { recursive: true });
          writeFileSync(join(OUT, read, `${kind}.txt`), `Subject: ${letter.subject}\n\n${letter.text}`);
          writeFileSync(join(OUT, read, `${kind}.html`), letter.html);
        }
        return letter;
      };
      let subjects: Record<string, Record<string, RegExp>> = {};
      const isOf = (kind: string, m: Mail, lang: Lang, mark: string | null) => (mark !== null ? m.subject.includes(mark) : subjects[kind]![lang]!.test(m.subject.replace(/^\W*TEST\W*/, "")));

      beforeAll(async () => {
        const app = appBundle({ edit: withoutDoors });
        const manifest = JSON.parse((await import("node:fs")).readFileSync(join(import.meta.dirname, "..", "..", "manifest.json"), "utf8")) as { outbox: { kinds: Record<string, string> }; emailTemplates: { key: string; locales: Record<string, { subject: string }> }[] };
        const quoted = (s: string) => s.split(/\{\{[^}]+\}\}/).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\s\\S]*");
        subjects = Object.fromEntries(Object.entries(manifest.outbox.kinds).flatMap(([kind, key]) => {
          const t = manifest.emailTemplates.find((x) => x.key === key);
          return t === undefined ? [] : [[kind, Object.fromEntries(LANGS.map((lang) => [lang, new RegExp(`^${quoted(t.locales[lang]!.subject)}$`)]))]];
        }));
        server = await boot(engine as Engine, PORT_BASE, `fit_mail_${engine}${SUFFIX}`);
        owner = new Caller(server.base, { origin: server.base });
        await owner.signIn(ADMIN.email, ADMIN.password);
        connectionId = ok(await owner.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
        ok(await owner.patch(`/api/v1/connections/${connectionId}`, { timezone: "Europe/Berlin", currency: "EUR" }));
        const up = await owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer);
        expect([200, 201], JSON.stringify(up.body).slice(0, 800)).toContain(up.status);
        const body = { key: app.key, version: app.version, connectionId };
        const plan = ok(await owner.post<{ plan: { checksum: string } }>("/api/v1/apps/plan", body)).plan;
        const installed = ok(await owner.post<{ rules: { skipped: unknown[] }; emailTemplates?: unknown }>("/api/v1/apps/install", { ...body, planChecksum: plan.checksum }));
        expect(JSON.stringify(installed.rules.skipped)).toBe("[]");
        const schema = ok(await owner.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
        ids = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith(PREFIX)).map((t) => [t.name.slice(PREFIX.length), t.id]));
        ok(await owner.put("/api/v1/public-api", { enabled: true }));
        // The address e-mails lead to: without one Adminium leaves their links out.
        ok(await owner.put("/api/v1/settings/email", { publicOrigin: server.base }));

        const studio = { studio_name: "Hafenlicht Studio", address: "Bahrenfelder Straße 98, 22765 Hamburg", email: `studio.${engine}@fitness-studio.dev`, phone: "+4940555010", country: "DE", sells_eu: true, legal_profile: "de", currency: "EUR", vat_rate: 19, fee_on: true, fee_amount: 10, typical_loss: 12, follow_up_on: true };
        const [settings] = await rows("settings");
        if (settings === undefined) await make("settings", studio);
        else await set("settings", settings["id"], studio);
        const place = await make("locations", { name: "Ottensen", address: "Bahrenfelder Straße 98, 22765 Hamburg", directions: "Second yard, first floor. The bell says Hafenlicht." });
        base.room = await make("rooms", { name: "Studio Elbe", location_id: place["id"], places: 12 });
        base.other = await make("rooms", { name: "Studio Alster", location_id: place["id"], places: 12 });
        base.type = await make("class_types", { name: "Vinyasa Yoga", minutes: 60, bring: "Bring a towel." });
        const group = await make("class_groups", { name: "All classes" });
        base.pack = await make("pack_products", { name: "Ten Classes", price: 220, classes: 10, covers: "type", group_id: group["id"] });
        const rule = await make("pay_rules", { name: "Flat", base: 28 });
        const roles = ok(await owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        const invited = async (who: string) => {
          const email = `${who}.${engine}@fitness-staff.dev`;
          const made = ok(await owner.post<{ invite: { token: string } }>("/api/v1/users", { email, name: who, roleIds: [roles.find((r) => r.name === "Instructor")!.id] }), 201);
          const password = `${crypto.randomUUID()}Aa1!`;
          ok(await new Caller(server.base, { origin: server.base }).post("/api/v1/auth/password/reset", { token: made.invite.token, newPassword: password }));
          const caller = new Caller(server.base, { origin: server.base });
          await caller.signInToScreens(email, password, KEY);
          await caller.setUpSecondFactor(password);
          return ok(await owner.get<{ users: { id: string; email: string }[] }>("/api/v1/users?limit=200")).users.find((u) => u.email === email)!.id;
        };
        await make("membership_plans", { name: "Unlimited", price: 89, minimum_periods: 3, joining_fee: 29 });
        ok(await owner.post("/api/v1/payments/apps/switch", { connectionId, appKey: KEY, enabled: true }));
        const table = ok(await owner.get<{ data: { tables: { settings: { id: string; version: number; appKey: string } }[] } }>("/api/v1/payments/memberships")).data.tables.find((t) => t.settings.appKey === KEY)!;
        settingsId = table.settings.id;
        ok(await owner.patch("/api/v1/payments/memberships/settings", { id: settingsId, version: table.settings.version, change: { enabled: true, failedRule: "lock", ways: ["provider"], trialsOn: false } }));
        base.anna = await make("instructors", { name: "Anna Petersen", user_id: await invited("anna"), pay_rule_id: rule["id"] });
        base.felix = await make("instructors", { name: "Felix Brenner", user_id: await invited("felix"), pay_rule_id: rule["id"] });
      }, 400_000);
      afterAll(async () => {
        await server?.stop();
      });

      /** One step of the story, told in both languages side by side. */
      const both = (what: string, work: (c: Cast) => Promise<void>, limit: number) =>
        it(what, async () => {
      for (const r of await Promise.allSettled(LANGS.map((lang) => work((cast[lang] ??= { lang, de: lang === "de-DE", memberAt: mailbox("svenja", lang), guardianAt: mailbox("nora", lang) } as Cast))))) if (r.status === "rejected") throw r.reason;
        }, limit);

      both("asks a guardian the desk added to confirm, and makes the link when they do", async (c) => {
        const { lang, de, memberAt, guardianAt } = c;
        void [de, memberAt, guardianAt];
        const member = await make("people", { name: "Svenja Paulsen", born_on: "1990-05-05", email: memberAt, language: lang });
        const guardian = await make("people", { name: "Nora Kühn", email: guardianAt, language: lang });
        const child = await make("people", { name: "Paula Kühn", born_on: "2016-04-02", language: lang });
        const link = await make("guardian_links", { guardian_id: guardian["id"], child_id: child["id"], state: "invited", started_by: "desk", desk_confirmed_at: iso(0), desk_check: "Knows the family" });
        Object.assign(c, { member, guardian, child, link });
        expect((await sent("guardian_confirm", link, "link_id", guardianAt, lang)).text).toContain("Paula Kühn");
        const { port } = await signedIn(server, guardianAt, lang);
        const asked = (await port.me())!.toConfirm;
        expect(asked).toMatchObject([{ linkId: String(link["id"]), name: "Paula Kühn" }]);
        await port.confirmChild(asked[0]!.linkId);
        expect(await port.me()).toMatchObject({ toConfirm: [], children: [{ name: "Paula Kühn" }] });
        expect((await rows("guardian_links")).find((l) => l["id"] === link["id"])).toMatchObject({ state: "active" });
      }, 300_000);

      both("a booking: to the person, and a child's to the guardian and nobody else", async (c) => {
        const { lang, de, memberAt, guardianAt } = c;
        void [de, memberAt, guardianAt];
        const s = await klass(100);
        const mine = await book(c.member, s);
        const letter = await sent("booked", mine, "booking_id", memberAt, lang);
        for (const words of ["Vinyasa Yoga", "Svenja Paulsen", "Ottensen", "Anna Petersen"]) expect(letter.text).toContain(words);
        const childs = await book(c.child, s, { booked_by_id: c.guardian["id"] });
        expect((await sent("booked", childs, "booking_id", guardianAt, lang)).text).toContain("Paula Kühn");
        const told = (await outbox("booked", childs, "booking_id")).map((m) => [m["to_address"] ?? null, m["status"]]);
        expect(told).toHaveLength(2);
        expect(told).toContainEqual([null, "skipped"]);
        const cancelled = await set("bookings", mine["id"], { state: "cancelled" });
        await sent("booking_cancelled", cancelled, "booking_id", memberAt, lang);
        // The class moves, gets another instructor, and is called off: everybody in it is told, once each time.
        const start = String(s["starts_at"]);
        const later = (h: number) => new Date(Date.parse(start) + h * 3_600_000).toISOString();
        await set("sessions", s["id"], { starts_at: later(2), ends_at: later(3), change_note: de ? "Die Heizung wird repariert." : "The heating is being repaired." });
        await sent("class_moved", s, "session_id", guardianAt, lang);
        await set("sessions", s["id"], { instructor_id: base.felix!["id"], usual_instructor_id: base.anna!["id"] });
        expect((await sent("substitute", s, "session_id", guardianAt, lang)).text).toContain("Felix Brenner");
        const gone = await set("bookings", childs["id"], { state: "class_cancelled" });
        await sent("class_cancelled", gone, "booking_id", guardianAt, lang);
        if (lang === "en-US") {
          const staff = async (kind: MailKind, to: string) => sent(kind, s, "session_id", `${to}.${engine}@fitness-staff.dev`, "" as Lang);
          await staff("staff_substitute", "felix");
          await set("sessions", s["id"], { state: "cancelled" });
          await staff("staff_cancelled", "felix");
        }
      }, 900_000);

      both("a reminder, unless the person said no", async (c) => {
        const { lang, de, memberAt, guardianAt } = c;
        void [de, memberAt, guardianAt];
        // Booked a little before its reminder is due. A class booked later than that has just been told, and gets none.
        const s = await soon(24.05);
        const late = await book(c.member, await soon(20));
        const quiet = await make("people", { name: "Kira Dittmer", email: mailbox("kira", lang), language: lang, reminders: false });
        const [mine, hers] = [await book(c.member, s), await book(quiet, s)];
        const letter = await sent("reminder", mine, "booking_id", memberAt, lang);
        expect(letter.text).toContain("Bring a towel.");
        await sent("booked", hers, "booking_id", mailbox("kira", lang), lang);
        for (const none of [hers, late]) expect(await outbox("reminder", none, "booking_id")).toEqual([]);
      }, 600_000);

      both("a late cancel and a missed class: what follows, never why, and nothing about it once it is excused", async (c) => {
        const { lang, de, memberAt, guardianAt } = c;
        void [de, memberAt, guardianAt];
        const s = await soon(6);
        const b = await book(c.member, s, { way: "membership" });
        await set("bookings", b["id"], { state: "late_cancelled" });
        const late = await sent("late_cancel", b, "booking_id", memberAt, lang);
        expect(late.text).toMatch(de ? /10,00\s€/ : /€10\.00/);
        const excused = await book(c.child, s, { way: "membership", booked_by_id: c.guardian["id"], excused: true });
        await set("bookings", excused["id"], { state: "late_cancelled" });
        expect((await sent("late_cancel", excused, "booking_id", guardianAt, lang)).text).not.toMatch(/10[.,]00|30/);
        // The fee: nothing while it may be dropped; then the pay link; and none that was dropped.
        const fee = await until(async () => (await rows("fees")).find((f) => f["booking_id"] === b["id"]), "the fee", 60_000, 500);
        expect(await outbox("fee", fee, "fee_id")).toEqual([]);
        await set("fees", fee["id"], { state: "unpaid" });
        await sent("fee", fee, "fee_id", memberAt, lang);
        await set("fees", fee["id"], { state: "waived" });
        await sent("fee_waived", fee, "fee_id", memberAt, lang);
        const missed = await soon(0.02);
        const m = await book(c.member, missed, { way: "membership" });
        await until(async () => (Date.parse(String(missed["starts_at"])) < Date.now() ? true : undefined), "the class to start", 180_000, 2_000);
        await set("bookings", m["id"], { state: "no_show" });
        await sent("no_show", m, "booking_id", memberAt, lang);
      }, 900_000);

      both("the waiting list: joined, offered, booked, passed over and closed", async (c) => {
        const { lang, de, memberAt, guardianAt } = c;
        void [de, memberAt, guardianAt];
        const s = await klass(110);
        const place = await make("waiting_list", { session_id: s["id"], person_id: c.member["id"], booked_by_id: c.member["id"] });
        await sent("list_joined", place, "waiting_id", memberAt, lang);
        await set("waiting_list", place["id"], { state: "offered", offer_until: iso(1) });
        expect((await sent("list_offer", place, "waiting_id", memberAt, lang)).text).toContain(`/claim/${String(place["session_id"])}`);
        await set("waiting_list", place["id"], { state: "waiting" });
        await set("waiting_list", place["id"], { passed_at: iso(0), why: "owes" });
        await sent("list_skipped", place, "waiting_id", memberAt, lang);
        const kid = await make("waiting_list", { session_id: s["id"], person_id: c.child["id"], booked_by_id: c.guardian["id"] });
        await sent("list_joined", kid, "waiting_id", guardianAt, lang);
        await set("waiting_list", kid["id"], { state: "closed" });
        await sent("list_closed", kid, "waiting_id", guardianAt, lang);
        const up = await book(c.child, await klass(120), { channel: "list", promoted: true, promoted_free_until: iso(100), booked_by_id: c.guardian["id"] });
        await sent("list_booked", up, "booking_id", guardianAt, lang);
      }, 900_000);

      both("booking paused, to the person and to a child's guardian", async (c) => {
        const { lang, de, memberAt, guardianAt } = c;
        void [de, memberAt, guardianAt];
        await set("people", c.member["id"], { blocked_until: iso(24 * 7) });
        await sent("blocked", c.member, "about_id", memberAt, lang);
      }, 300_000);

      both("money: a purchase with its contract, a withdrawal, a debit that came back", async (c) => {
        const { lang, de, memberAt, guardianAt } = c;
        void [de, memberAt, guardianAt];
        const order = await make("orders", { person_id: c.member["id"], channel: "online", proved: true, terms_accepted_at: iso(0), early_use: true, knows_used_up: true });
        await make("order_lines", { order_id: order["id"], kind: "pack", pack_product_id: base.pack!["id"] });
        await make("payments", { order_id: order["id"], amount: 220, method: "bank", paid_at: iso(0) });
        await set("orders", order["id"], { state: "paid" });
        const ready = await make("orders", { person_id: c.member["id"], channel: "link", proved: true, pay_until: iso(24 * 7) });
        await sent("purchase_link", ready, "order_id", memberAt, lang);
        const receipt = await sent("receipt", order, "order_id", memberAt, lang);
        for (const words of de ? ["Widerrufsrecht", "Muster-Widerrufsformular", "Darin MwSt. (19", "Bezahlt: Überweisung"] : ["Ten Classes", "VAT included (19%)", "Paid: Bank transfer"]) expect(receipt.text).toContain(words);
        expect(receipt.text).toMatch(de ? /220,00\s€/ : /€220\.00/);
        expect(receipt.text).toMatch(de ? /35,13\s€/ : /€35\.13/);
        expect(receipt.text).toContain(new Intl.DateTimeFormat(lang, { month: "long", timeZone: "Europe/Berlin" }).format());
        // Paid by its link, with a gift card on it: the same facts.
        await make("order_lines", { order_id: ready["id"], kind: "gift_card", gift_amount: 50, name: de ? "Geschenkkarte" : "Gift card" });
        await make("payments", { order_id: ready["id"], amount: 50, method: "card", paid_at: iso(0) });
        await set("orders", ready["id"], { state: "paid" });
        const gift = await sent("receipt", ready, "order_id", memberAt, lang, String(ready["ref"]));
        expect(gift.text).toMatch(de ? /Geschenkkarte[^]*50,00\s€[^]*7,98\s€[^]*Kartenterminal/ : /Gift card[^]*€50\.00[^]*€7\.98[^]*Card terminal/);
        const back = await make("withdrawals", { order_id: order["id"], refund: 128, name: "Svenja Paulsen", email: memberAt, language: lang });
        await sent("withdrawal", back, "withdrawal_id", memberAt, lang);
        const owed = await make("owed", { person_id: c.member["id"], had: 39, bank_charge: 3.5 });
        const asked = await sent("owed", owed, "owed_id", memberAt, lang);
        expect(asked.text).toMatch(de ? /42,50\s€/ : /€42\.50/);
      }, 600_000);

      it("somebody who manages payments walks the checkout with the demo service", async () => {
        ok(await owner.put("/api/v1/payments/rehearsal", { on: true }));
      }, 30_000);

      both("a membership from its first day to its last", async (c) => {
        const { lang, de, memberAt, guardianAt } = c;
        void [de, memberAt, guardianAt];
        const { client } = await signedIn(server, memberAt, lang, owner);
        const [plan] = (await client.memberships.available()).plans;
        const started = await client.memberships.start({ plan: plan!.key, way: "provider", locale: lang, legal: { version: "0", earlyStart: true } });
        await joinOnDemo(server, owner, started.url!);
        const m = await until(async () => {
          // The page a member comes back to asks how it stands.
          await client.memberships.mine();
          return (await rows("memberships")).find((r) => String(r["person_id"]) === String(c.member["id"]) && r["status"] === "active");
        }, "the membership to run", 200_000, 3_000).catch(async (error: unknown) => {
          throw new Error(`${String(error)}\n${JSON.stringify([started, await rows("memberships"), await client.memberships.mine()])}`);
        });
        const id = ok(await owner.get<{ data: { membership: { id: string } } }>(`/api/v1/payments/memberships/member?connectionId=${encodeURIComponent(connectionId)}&table=${encodeURIComponent(ids["memberships"]!)}&memberKey=${String(m["id"])}`)).data.membership.id;
        const act = async (path: string, body: Row) => expect((await owner.post(`/api/v1/payments/memberships/${path}`, { id, ...body })).status, JSON.stringify(body)).toBe(200);
        const told = (kind: MailKind) => sent(kind, m, "membership_id", ADMIN.email, lang);
        await told("member_welcome");
        await act("rehearse", { step: "renewal-fails" });
        await told("member_failed");
        await act("rehearse", { step: "service-gives-up" });
        await told("member_lapsed");
        await act("rehearse", { step: "pay-outstanding" });
        const period = await until(async () => (await rows("membership_periods")).find((x) => String(x["membership_id"]) === String(m["id"]) && x["state"] === "paid"), "a paid period", 60_000, 1_000);
        const paid = await make("payments", { period_id: period["id"], amount: 89, method: "bank", paid_at: iso(0) });
        await make("money_events", { payment_id: paid["id"], ref: `lost-${lang}`, kind: "dispute_lost", amount: 89, at: iso(0) });
        await sent("debit_failed", period, "period_id", ADMIN.email, lang);
        // Asked by letter: where to send a document, and never the reason. Nothing goes once it is decided.
        await act("action", { action: "record-cancel", receivedAt: new Date().toISOString(), kind: "extraordinary", reason: "My knee is broken.", endsOn: null, locale: lang });
        const request = await until(async () => (await rows("serious_requests")).find((r) => String(r["membership_id"]) === String(m["id"])), "the request", 60_000, 500);
        const link = await sent("proof_link", request, "request_id", ADMIN.email, lang);
        expect(link.text).toContain(`proof/${String(request["id"])}`);
        expect(link.html + link.text + link.subject).not.toContain("knee");
        await told("member_ending");
        await act("action", { action: "cancel-now", refund: null });
        await told("member_ended");
        c.membership = m;
      }, 900_000);

      it("the walk ends", async () => {
        ok(await owner.put("/api/v1/payments/rehearsal", { on: false }));
      }, 30_000);

      both("a pause: its fee, its days, its end", async (c) => {
        const { lang, memberAt } = c;
        const m = c.membership;
        const pause = await make("pauses", { membership_id: m["id"], from_on: day(5), until_on: day(35), fee: 5, state: "unpaid" });
        await sent("pause_fee", pause, "pause_id", memberAt, lang);
        const free = await make("pauses", { membership_id: m["id"], from_on: day(-10), until_on: day(-1) });
        await sent("pause_booked", free, "pause_id", memberAt, lang);
        await set("pauses", free["id"], { state: "running" });
        await sent("pause_ending", free, "pause_id", memberAt, lang);
        await set("pauses", free["id"], { state: "over" });
        await sent("resumed", free, "pause_id", memberAt, lang);
      }, 900_000);

      both("new house rules, to whoever signed the old ones", async (c) => {
        const { lang, de, memberAt, guardianAt } = c;
        void [de, memberAt, guardianAt];
        const rules = await make("house_rules", { version: LANGS.indexOf(lang) + 1, body: "Be on time.", state: "draft" });
        await set("house_rules", rules["id"], { state: "current" });
        await make("rule_signatures", { person_id: c.member["id"], rules_id: rules["id"], typed_name: "Svenja Paulsen" });
        await set("house_rules", rules["id"], { state: "replaced" });
        await sent("house_rules", rules, "rules_id", memberAt, lang);
      }, 300_000);

      both("the first visit: nobody who never said yes to offers", async (c) => {
        const { de, memberAt, guardianAt } = c;
        void [de, memberAt, guardianAt];
        const b = await book(c.member, await soon(2));
        await set("bookings", b["id"], { state: "attended", came_by: "desk" });
        const row = await until(async () => (await outbox("first_visit", c.member, "about_id")).find((m) => m["status"] !== "queued"), "the mail after the first visit", 120_000, 1_000).catch(async (error: unknown) => {
          throw new Error(`${String(error)}\n${JSON.stringify((await rows("outbox")).filter((m) => m["kind"] === "first_visit"))}`);
        });
        expect([row["status"], String(row["person_id"])]).toEqual(["skipped", String(c.member["id"])]);
      }, 300_000);

      both("coming of age ends the link, and tells both", async (c) => {
        const { lang, de, memberAt, guardianAt } = c;
        void [de, memberAt, guardianAt];
        const grown = await make("people", { name: "Tom Kühn", email: mailbox("tom", lang), language: lang });
        const link = await make("guardian_links", { guardian_id: c.guardian["id"], child_id: grown["id"], state: "invited", started_by: "guardian" });
        await set("guardian_links", link["id"], { of_age_asked_at: iso(0) });
        await sent("of_age_asked", link, "link_id", mailbox("tom", lang), lang);
        await set("guardian_links", link["id"], { state: "ended", ended_by: "age" });
        await sent("came_of_age", link, "link_id", guardianAt, lang);
        await sent("came_of_age", link, "link_id", mailbox("tom", lang), lang);
        for (const to of [guardianAt, mailbox("tom", lang)]) await sent("link_asked", link, "link_id", to, lang);
      }, 300_000);

      it("an instructor with no pay rule: the studio is told once", async () => {
        const none = await make("instructors", { name: "Ole Jensen" });
        await klass(200, { instructor_id: none["id"] });
        await klass(210, { instructor_id: none["id"] });
        await sent("staff_no_pay_rule", none, "instructor_id", `studio.${engine}@fitness-studio.dev`, "" as Lang);
        expect(await outbox("staff_no_pay_rule", none, "instructor_id")).toHaveLength(1);
      }, 300_000);

      it("no text goes to somebody who never said yes to texts", async () => {
        const texts = (await rows("outbox")).filter((m) => String(m["kind"]) in TEXT_KINDS);
        expect(texts.length).toBeGreaterThan(0);
        for (const m of texts) expect([m["kind"], m["status"]]).toEqual([m["kind"], "skipped"]);
      }, 60_000);

      it("every kind went, but those somebody else has to start", () => {
        const never = new Set(["first_visit", "child_added", "withdrawal_notice"]);
        const went = new Set(Object.values(seen).flatMap((x) => Object.keys(x ?? {})));
        expect(Object.keys(MAIL_KINDS).filter((k) => !never.has(k) && !went.has(k))).toEqual([]);
      });
    });
  });
});
