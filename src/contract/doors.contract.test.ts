/**
 * THE STUDIO'S DOORS, AS THE PEOPLE WHO STAND BEFORE THEM: a member, a guardian, a teenager, the front desk, a manager of
 * this location and of the other one, an instructor, and the tablet, each on a real server through the app's own two sides.
 *
 * A small studio of its own, on a Monday morning of the server's own clock. Offers, Forms and the holiday calendars are
 * installed beside the app (`ADD_ONS_REPO`, one checkout or several, `a:b`); money is Adminium's demo service.
 *
 * It takes four ports from `DOORS_PORT_BASE` (5081).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import type { PublicClient } from "@adminiumjs/public-client";

import { Late, Refused, type Booking, type MemberPort, type Session } from "../data/port.ts";
import { dayIn } from "../i18n/format.ts";
import { KEY } from "../manifest/build.ts";
import { DeskRefused } from "../staff/desk.ts";
import { liveStaff } from "../staff/live.ts";
import type { StaffPort } from "../staff/port.ts";
import { addOnBundle, appBundle, boot, Caller, ENGINES, missing, missingAddOns, ok, serverVersion, until, type Bundle, type Engine, type Server } from "../testing/contract-harness.ts";
import { joinOnDemo, mailsTo, payOnDemo, signedIn } from "../testing/member.ts";

const ADD_ONS = ["offers", "forms", "holiday-calendars"];
const why = missing() ?? missingAddOns(...ADD_ONS);
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["DOORS_PORT_BASE"] ?? 5081);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const PREFIX = `${KEY}_`;
/** Monday 11 January 2027, 10:00 in Hamburg. */
const NOW = Date.parse("2027-01-11T09:00:00Z");
const [HOUR, DAY] = [3_600_000, 86_400_000];
const ZONE = "Europe/Berlin";
type Row = Record<string, unknown>;
interface Member { row: Row; port: MemberPort; client: PublicClient }

describe.skipIf(why !== null)(`the doors${why === null ? ` (${serverVersion()})` : `, skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) =>
    describe.skipIf(!available)(`on ${engine}`, () => {
      let server: Server;
      let owner: Caller;
      let connectionId = "";
      let ids: Record<string, string> = {};
      /** The server's clock, as a page works it out. */
      let clock = NOW;
      let setAt = Date.now();
      const now = () => clock + (Date.now() - setAt);
      const offset = () => clock - setAt;
      const iso = (at: number) => new Date(at).toISOString();
      const later = async (at: number) => {
        await server.setClock(at);
        [clock, setAt] = [at, Date.now()];
      };

      const url = (ref: string) => `/api/v1/data/${connectionId}/${encodeURIComponent(ids[ref]!)}`;
      const rows = async (ref: string, caller: Caller = owner): Promise<Row[]> => {
        const out: Row[] = [];
        for (let at = 0; ; at += 200) {
          const page = ok(await caller.get<{ data: Row[] }>(`${url(ref)}?limit=200&offset=${String(at)}`)).data;
          out.push(...page);
          if (page.length < 200) return out;
        }
      };
      const row = async (ref: string, id: unknown) => (await rows(ref)).find((r) => String(r["id"]) === String(id))!;
      const make = async (ref: string, values: Row, caller: Caller = owner): Promise<Row> => ok(await caller.post<{ data: Row }>(url(ref), { values }), 201).data;
      const set = async (ref: string, id: unknown, values: Row): Promise<Row> => ok(await owner.patch<{ data: Row }>(`${url(ref)}/${String(id)}`, { values })).data;

      // ── the studio ──
      const at: Record<"ottensen" | "winterhude" | "hall" | "loft" | "bikes" | "yoga" | "kids" | "openDay" | "five" | "here" | "unlimited" | "twice" | "dance" | "settings" | "anna" | "felix" | "greta", Row> = {} as never;
      const staff: Record<"manager" | "desk" | "other" | "anna" | "felix" | "kiosk", { caller: Caller; id: string; port: StaffPort }> = {} as never;
      let slot = 0;
      /** A class of its own: from next Monday on, two hours apart, so nobody is in two at once. */
      const klass = async (more: Row & { at?: number } = {}): Promise<Row> => {
        const { at: when, ...values } = more;
        for (;;) {
          slot += 1;
          const starts = when ?? NOW + 7 * DAY + slot * 2 * HOUR;
          const reply = await owner.post<{ data: Row }>(url("sessions"), { values: { class_type_id: at.yoga["id"], room_id: at.hall["id"], places: 9, starts_at: iso(starts), ends_at: iso(starts + HOUR), ...values } });
          // The room or the instructor has a class then: the next hour that is free.
          if (when === undefined && reply.code === "BOOKING_TAKEN") continue;
          return ok(reply, 201).data;
        }
      };
      const person = async (name: string, more: Row = {}): Promise<Row> => make("people", { name, email: `${name.toLowerCase().replace(/[^a-z]+/g, ".")}.${engine}@fitness-members.dev`, born_on: "1990-05-05", language: "en-US", home_location_id: at.ottensen["id"], ...more });
      /** Five sign-ins a minute from one address: each waits its minute, on the server's clock. */
      const enter = async (who: Row, pays = false): Promise<Member> => {
        await later(now() + 65_000);
        // A rehearsal lasts four hours, and this day has more of them.
        if (pays) ok(await owner.put("/api/v1/payments/rehearsal", { on: true }));
        return { row: who, ...(await signedIn(server, String(who["email"]), "en-US", pays ? owner : undefined, offset())) };
      };
      const member = async (name: string, more: Row = {}, pays = false): Promise<Member> => {
        const m = await enter(await person(name, more), pays);
        if (more["born_on"] !== null) await m.port.sign(1, name, null);
        return m;
      };
      /** Joined on the page and paid with the demo service; it runs at once unless said otherwise. */
      const joined = async (m: Member, plan: Row = at.unlimited, early = true, forId: string | null = null) => {
        const done = await m.port.join({ what: { plan: String(plan["id"]) }, forId }, { service: null, early, signature: forId === null ? null : "Signed For My Child", health: null });
        if (done.kind === "pay") await joinOnDemo(server, owner, done.url);
        return until(async () => (await m.port.wallet()).memberships.find((x) => x.planId === String(plan["id"]) && x.state === (early ? "active" : "scheduled")), "the membership", 60_000, 500);
      };
      const buys = async (m: Member, pack: Row = at.five, early = true, forId: string | null = null) => {
        const done = await m.port.join({ what: { pack: String(pack["id"]) }, forId }, { service: null, early, signature: null, health: null });
        if (done.kind !== "pay") throw new Error("a pack is paid for");
        await payOnDemo(server, owner, done.url);
        return until(async () => (await m.port.wallet()).packs.filter((p) => p.name === pack["name"]).at(-1), "the pack", 60_000, 500);
      };
      const books = async (m: Member, s: Row, forId: string | null = null, key = crypto.randomUUID()): Promise<Booking> => {
        const answer = await m.port.mayBook(String(s["id"]), forId);
        if (answer.may !== "book" || answer.holdings.length === 0) throw new Error(`not bookable: ${JSON.stringify([answer.may, answer.refusal])}`);
        const done = await m.port.book({ sessionId: String(s["id"]), forId, with: { holding: answer.holdings[0]!.key }, spotId: answer.spots?.find((x) => x.state === "free")?.id ?? null, price: null, key });
        if (done.kind !== "booked") throw new Error("booked with something held, nothing is paid");
        return done.booking;
      };
      const mine = async (m: Member, s: Row, forId: string | null = null) => (await m.port.bookings()).filter((b) => b.sessionId === String(s["id"]) && b.forId === forId);
      const said = async <T,>(work: Promise<T>): Promise<T> => work.catch((error: unknown) => { throw new Error(`${String(error)} ${JSON.stringify((error as { details?: unknown }).details ?? {})}`, { cause: error }); });
      const refusedWith = async (work: Promise<unknown>) => work.then(() => "nothing refused", (error: unknown) => (error instanceof Refused ? error.refusal.why : error instanceof DeskRefused ? error.refusal.reason : `${String(error)} ${JSON.stringify((error as { params?: unknown }).params ?? (error as { details?: unknown }).details ?? {})}`));

      const portOf = async (caller: Caller): Promise<StaffPort> => {
        const doc = ok(await caller.get<Record<string, unknown>>(`/apps/${KEY}/staff/surface-config.json`));
        return liveStaff(parseStaffConfig(doc as never, { base: `/apps/${KEY}/staff/` })!, async () => String(doc["csrfToken"]), caller.fetcher());
      };
      const hire = async (who: keyof typeof staff, role: string, location: Row | null, as?: string) => {
        const roles = ok(await owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        const email = `${who}.${engine}@fitness-staff.dev`;
        const made = ok(await owner.post<{ invite: { token: string }; user: { id: string } }>("/api/v1/users", { email, name: `${who} (${role})`, roleIds: [roles.find((r) => r.name === role)!.id] }), 201);
        const password = `${crypto.randomUUID()}Aa1!`;
        ok(await new Caller(server.base, { origin: server.base }).post("/api/v1/auth/password/reset", { token: made.invite.token, newPassword: password }));
        const caller = new Caller(server.base, { origin: server.base });
        await caller.signInToScreens(email, password, KEY);
        if (role !== "Check-in tablet") await caller.setUpSecondFactor(password, now());
        if (location !== null) await make("location_staff", { location_id: location["id"], user_id: made.user.id, as });
        staff[who] = { caller, id: made.user.id, port: await portOf(caller) };
      };

      beforeAll(async () => {
        server = await boot(engine as Engine, PORT_BASE, `fit_doors_${engine}${SUFFIX}`, { CONTRACT_NOW: String(NOW) });
        [clock, setAt] = [NOW, Date.now()];
        owner = new Caller(server.base, { origin: server.base });
        await owner.signIn(ADMIN.email, ADMIN.password);
        await later(NOW);
        connectionId = ok(await owner.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
        ok(await owner.patch(`/api/v1/connections/${connectionId}`, { timezone: ZONE, currency: "EUR" }));
        const upload = async (kind: "apps" | "add-ons", b: Bundle) => {
          const up = await owner.post(`/api/v1/${kind}/upload?expectedSha512=${encodeURIComponent(b.integrity)}`, b.buffer);
          expect([200, 201], `${b.key}: ${JSON.stringify(up.body).slice(0, 800)}`).toContain(up.status);
        };
        const beside = ADD_ONS.map(addOnBundle);
        for (const b of beside) await upload("add-ons", b);
        const app = appBundle();
        await upload("apps", app);
        const body = { key: app.key, version: app.version, connectionId };
        const { plan } = ok(await owner.post<{ plan: { checksum: string; installable: boolean } }>("/api/v1/apps/plan", body));
        expect(plan.installable, JSON.stringify({ ...plan, create: undefined, references: undefined }).slice(0, 3000)).toBe(true);
        const installed = ok(await owner.post<{ rules: { skipped: unknown[] } }>("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, addOns: beside.map(({ key, version }) => ({ key, version })) }));
        expect(JSON.stringify(installed.rules.skipped)).toBe("[]");
        const schema = ok(await owner.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
        ids = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith(PREFIX) || /^(forms|offers)_/.test(t.name)).map((t) => [t.name.replace(PREFIX, ""), t.id]));
        ok(await owner.put("/api/v1/public-api", { enabled: true }));
        ok(await owner.put("/api/v1/settings/email", { publicOrigin: server.base }));
        ok(await owner.put("/api/v1/privacy/notice", { businessName: "Hafenlicht Studio", noticeUrl: "https://hafenlicht.example/privacy" }));

        const studio = { studio_name: "Hafenlicht Studio", country: "DE", legal_profile: "de", currency: "EUR", fee_on: true, fee_amount: 10, typical_loss: 12, cancel_hours: 12, strikes_count: 3, kiosk_on: true, hand_bank: true, hand_till: true, opening: "rolling", open_days: 60, weeks_ahead: 2 };
        const [found] = await rows("settings");
        at.settings = found === undefined ? await make("settings", studio) : await set("settings", found["id"], studio);
        at.ottensen = await make("locations", { name: "Ottensen" });
        at.winterhude = await make("locations", { name: "Winterhude" });
        at.hall = await make("rooms", { name: "Hall", location_id: at.ottensen["id"], places: 9 });
        at.loft = await make("rooms", { name: "Loft", location_id: at.winterhude["id"], places: 12 });
        at.bikes = await make("rooms", { name: "Bikes", location_id: at.ottensen["id"], places: 3, pick_spot: true });
        for (const n of [1, 2, 3]) await make("spots", { room_id: at.bikes["id"], name: `B${String(n)}`, number: n, row: 1, col: n, kind: "bike" });
        const rules = await make("house_rules", { version: 1, body: "Be kind.\nWipe down your mat." });
        await set("house_rules", rules["id"], { state: "current" });
        const group = await make("class_groups", { name: "Every class" });
        const single = await make("drop_ins", { name: "Single class", price: 34 });
        at.yoga = await make("class_types", { name: "Vinyasa Yoga", wide_group_id: group["id"], drop_in_id: single["id"] });
        at.kids = await make("class_types", { name: "Kids Dance", kind: "kids", age_from: 6, age_to: 9 });
        at.openDay = await make("class_types", { name: "Open Day", free: true });
        at.five = await make("pack_products", { name: "Five Classes", price: 120, classes: 5, valid_days: 365, covers: "type", group_id: group["id"] });
        at.here = await make("pack_products", { name: "Ottensen Three", price: 60, classes: 3, valid_days: 90, covers: "type", group_id: group["id"], everywhere: false, only_at: String(at.ottensen["id"]) });
        at.unlimited = await make("membership_plans", { name: "Unlimited", price: 89, minimum_periods: 3, joining_fee: 29, pause_on: true, pauses_a_year: 2, pause_min_periods: 1, pause_max_periods: 2, pause_fee: 15, pause_moves_term: true });
        at.twice = await make("membership_plans", { name: "Two a Month", price: 49, per_month: 2 });
        at.dance = await make("membership_plans", { name: "Kids Dance", price: 39, covers: "chosen", guardians_only: true });
        await make("plan_class_types", { plan_id: at.dance["id"], class_type_id: at.kids["id"] });

        ok(await owner.post("/api/v1/payments/apps/switch", { connectionId, appKey: KEY, enabled: true }));
        const table = ok(await owner.get<{ data: { tables: { settings: { id: string; version: number; appKey: string } }[] } }>("/api/v1/payments/memberships")).data.tables.find((t) => t.settings.appKey === KEY)!;
        ok(await owner.patch("/api/v1/payments/memberships/settings", { id: table.settings.id, version: table.settings.version, change: { enabled: true, failedRule: "lock", ways: ["provider"], trialsOn: false } }));
        ok(await owner.put("/api/v1/payments/rehearsal", { on: true }));

        await hire("manager", "Studio manager", at.ottensen, "manager");
        await hire("other", "Studio manager", at.winterhude, "manager");
        await hire("desk", "Front desk", at.ottensen, "desk");
        await hire("anna", "Instructor", null);
        await hire("felix", "Instructor", null);
        await hire("kiosk", "Check-in tablet", at.ottensen, "kiosk");
        const rule = await make("pay_rules", { name: "Flat", base: 28 });
        at.anna = await make("instructors", { name: "Anna Petersen", user_id: staff.anna.id, pay_rule_id: rule["id"] });
        at.felix = await make("instructors", { name: "Felix Brenner", user_id: staff.felix.id, pay_rule_id: rule["id"] });
        at.greta = await make("instructors", { name: "Greta Sommer", pay_rule_id: rule["id"] });
        for (const [who, where] of [[at.anna, at.ottensen], [at.felix, at.ottensen], [at.greta, at.winterhude]] as const) await make("instructor_locations", { instructor_id: who["id"], location_id: where["id"] });
      }, 600_000);
      afterAll(async () => {
        const odd = (server?.log() ?? "").split("\n").filter((line) => /"level":(50|60)/.test(line));
        if (odd.length > 0) console.warn(engine, "errors in the server's log:", odd.length, odd.slice(0, 4).join("\n").slice(0, 3000));
        await server?.stop();
      });

      it("somebody new signs in with an address nobody had, and has a name once they sign the house rules", async () => {
        const email = `neu.hier.${engine}@fitness-members.dev`;
        const { port } = await signedIn(server, email, "de-DE", undefined, offset());
        expect(await port.me()).toMatchObject({ email, name: "" });
        await port.sign(1, "Neu Hier", null);
        expect(await port.me()).toMatchObject({ name: "Neu Hier" });
        expect((await rows("people")).filter((p) => p["email"] === email)).toMatchObject([{ made_by: "self", state: "active", language: "de-DE" }]);
        // Twice is one person; and a page is told nothing of an address that has one.
        await later(now() + 65_000);
        const page = await (await import("../testing/member.ts")).memberPage(server, undefined, offset());
        expect(await page.port.sendCode(email, "de-DE")).toBeUndefined();
        expect((await rows("people")).filter((p) => p["email"] === email)).toHaveLength(1);
        const answer = await page.client.create<Row>(Object.keys((await page.client.config()).refs).find((r) => /sign_ups/.test(r))!, { email });
        expect(JSON.stringify(answer)).not.toMatch(/person|email|name/);
      }, 120_000);

      it("a date of birth is asked once, before the first thing that costs money, and signs nobody up without it", async () => {
        const nora = await member("Nora Neu", { born_on: null }, true);
        const terms = (await nora.port.joinTerms({ what: { plan: String(at.unlimited["id"]) }, forId: null }))!;
        expect(terms).toMatchObject({ askBorn: true, minor: false, asksEarly: true });
        expect(await refusedWith(nora.port.join({ what: { pack: String(at.five["id"]) }, forId: null }, { service: null, early: true, signature: "Nora Neu", health: null }))).toBe("born");
        await nora.port.saveBorn("1988-03-02", null);
        expect((await nora.port.joinTerms({ what: { plan: String(at.unlimited["id"]) }, forId: null }))!).toMatchObject({ askBorn: false, minor: false, rules: { version: 1 }, later: { startsOn: "2027-01-26" } });
        // Kept once: a second one is the studio's to change.
        expect(await refusedWith(nora.port.saveBorn("2001-01-01", null))).toBe("ask");
        expect(String((await row("people", nora.row["id"]))["born_on"])).toContain("1988-03-02");
      }, 120_000);

      it("a membership books: the house rules first, the same press once, given up in time and booked again", async () => {
        const lena = await enter(await person("Lena Voss"), true);
        const s = await klass();
        expect((await lena.port.mayBook(String(s["id"]), null)).rules).toMatchObject({ version: 1 });
        const signed = await lena.port.sign(1, "Lena Voss", null);
        expect(await lena.port.sign(1, "Lena Voss", null)).toBe(signed);
        expect((await rows("rule_signatures")).filter((x) => x["person_id"] === lena.row["id"])).toMatchObject([{ typed_name: "Lena Voss", where: "online", version: 1 }]);
        expect(await joined(lena)).toMatchObject({ plan: "Unlimited", state: "active", minimumEnds: "2027-04-10" });
        const key = crypto.randomUUID();
        const holding = (await lena.port.mayBook(String(s["id"]), null)).holdings[0]!.key;
        const press = () => lena.port.book({ sessionId: String(s["id"]), forId: null, with: { holding }, spotId: null, price: null, key });
        const first = await books(lena, s, null, key);
        expect(first).toMatchObject({ way: "membership", state: "booked" });
        // The same press again is the same booking: one row, and nothing refused.
        expect(await press()).toMatchObject({ kind: "booked", booking: { id: first.id } });
        expect((await rows("bookings")).filter((b) => b["person_id"] === lena.row["id"])).toHaveLength(1);
        expect(await refusedWith(lena.port.book({ sessionId: String(s["id"]), forId: null, with: { holding: "999" }, spotId: null, price: null, key: crypto.randomUUID() }))).toBe("already");
        const [booked] = await mine(lena, s);
        expect(booked).toMatchObject({ used: "Unlimited" });
        const free = await lena.port.mayCancel(booked!);
        expect(free).toMatchObject({ outcome: "free" });
        await lena.port.cancel(booked!, free, false);
        await books(lena, s);
        expect((await mine(lena, s)).map((b) => b.state).sort()).toEqual(["booked", "cancelled"]);
        const kept = (await rows("bookings")).find((b) => b["person_id"] === lena.row["id"] && b["state"] === "booked")!;
        expect([String(kept["payer_id"]), String(kept["booked_by_id"]), Number(kept["pays_themself"])]).toEqual([String(lena.row["id"]), String(lena.row["id"]), 1]);
      }, 240_000);

      it("a plan of two classes a month stops at the third, and says from when it counts anew", async () => {
        const ada = await member("Ada Lind", {}, true);
        await joined(ada, at.twice);
        for (let n = 0; n < 2; n += 1) await books(ada, await klass());
        const third = await ada.port.mayBook(String((await klass())["id"]), null);
        expect(third).toMatchObject({ holdings: [], refusal: { why: "limit", per: "month", of: 2, again: "2027-02-11" } });
      }, 240_000);

      it("a pack: spent, what is left read by its holder, held to its locations, and from day fifteen without the tick", async () => {
        const tim = await member("Tim Berger", {}, true);
        expect(await buys(tim, at.here)).toMatchObject({ name: "Ottensen Three", left: 3, state: "ready", places: [String(at.ottensen["id"])] });
        // Sold in the buyer's own language, for what Offers may write to them about it.
        expect((await rows("offers_vouchers")).at(-1)).toMatchObject({ language: "en-US" });
        await books(tim, await klass());
        await until(async () => (await tim.port.wallet()).packs[0]!.left === 2 || undefined, "a class off the pack", 20_000, 300);
        const there = await klass({ room_id: at.loft["id"] });
        expect(await tim.port.mayBook(String(there["id"]), null)).toMatchObject({ holdings: [] });
        // Bought without asking to use it at once: good from the fifteenth day.
        const kai = await member("Kai Sommer", {}, true);
        expect(await buys(kai, at.five, false)).toMatchObject({ left: 5, state: "waiting", usableFrom: "2027-01-26" });
        const before = await klass({ at: NOW + 9 * DAY });
        expect((await kai.port.mayBook(String(before["id"]), null)).holdings).toEqual([]);
      }, 300_000);

      it("an intro offer is sold once, to somebody new; the desk sells it again and says why", async () => {
        const intro = await make("pack_products", { name: "Intro Three", price: 30, classes: 3, valid_days: 30, covers: "type", group_id: at.five["group_id"], intro: true });
        const nia = await member("Nia Frisch", {}, true);
        const s = await klass();
        const offer = await nia.port.mayBook(String(s["id"]), null);
        expect(offer).toMatchObject({ holdings: [], buy: { intro: { id: String(intro["id"]), price: 30 } } });
        const what = { what: { pack: String(intro["id"]) }, forId: null };
        const consent = { service: null, early: true, signature: null, health: null };
        expect(await buys(nia, intro)).toMatchObject({ left: 3 });
        await books(nia, s);
        // Not again: neither offered on the page nor taken by it, however it is asked.
        expect(await nia.port.joinTerms(what)).toMatchObject({ services: [], newOnly: true });
        const buy = Object.entries((await nia.client.config()).refs).find(([name, r]) => /orders_verified$/.test(name) && r.actions.includes("create"))![0];
        await expect(nia.client.createTree(buy, { values: { early_use: true, client_key: crypto.randomUUID() }, children: { order_lines: [{ values: { pack_product_id: intro["id"] } }] } })).rejects.toMatchObject({ code: "PUBLIC_WRITE_REFUSED" });
        expect(await refusedWith(nia.port.join(what, consent))).toBe("ask");
        const ask = { person: String(nia.row["id"]), pack: String(intro["id"]) };
        expect(await refusedWith(staff.desk.port.desk.prepare(ask))).toBe("newcomers-only");
        expect(await staff.desk.port.desk.prepare({ ...ask, why: "Her first class fell out" })).toEqual({ sentTo: String(nia.row["email"]) });
        expect((await rows("order_lines")).at(-1)).toMatchObject({ intro: true, intro_reason: "Her first class fell out" });
      }, 240_000);

      it("a full class: the first whose holding pays is booked as a place frees, and the desk sees who is next and by what", async () => {
        const [ana, ben, cem, dora] = [await member("Ana Voll", {}, true), await member("Ben Voll", {}, true), await member("Cem Wartet", {}, true), await member("Dora Wartet", {}, true)] as [Member, Member, Member, Member];
        for (const m of [ana, ben]) await joined(m);
        await buys(cem);
        const s = await klass({ places: 2 });
        const id = String(s["id"]);
        for (const m of [ana, ben]) await books(m, s);
        expect(await cem.port.mayBook(id, null)).toMatchObject({ may: "wait", refusal: { why: "full" }, list: { waiting: 0, position: 1 } });
        const place = await cem.port.joinList(id, null, "k");
        expect(place).toMatchObject({ position: 1, of: 1, state: "waiting", uses: "Five Classes", way: "pack" });
        expect(await dora.port.joinList(id, null, "k")).toMatchObject({ position: 2, uses: null });
        // The desk sees who is next and what would pay; another location's desk nothing; and nobody types themself onto it.
        const line = await staff.desk.port.rows("waiting_list", { where: [{ column: "session_id", op: "eq", value: id }] });
        const verdicts = await staff.desk.port.desk.verdicts(id);
        expect(line.map((w) => verdicts.get(String(w["id"]))?.then)).toEqual(["booked", "offered"]);
        await expect(staff.other.port.desk.verdicts(id)).rejects.toThrow();
        expect((await owner.post(url("waiting_list"), { values: { session_id: s["id"], person_id: ana.row["id"] } })).status).toBe(403);
        const [first] = await mine(ana, s);
        await ana.port.cancel(first!, await ana.port.mayCancel(first!), false);
        const up = await until(async () => (await mine(cem, s))[0], "the first in line booked", 150_000, 4_000);
        expect(up).toMatchObject({ state: "booked", promoted: true, way: "pack" });
        expect(await cem.port.waiting()).toEqual([]);
        // Somebody with nothing is offered a place to buy only where a service takes real money, which none does here: she
        // goes on waiting, and gives her turn up.
        expect(await dora.port.waiting()).toMatchObject([{ position: 1, state: "waiting" }]);
        expect(await dora.port.offer(id)).toBeNull();
        await dora.port.leaveList((await dora.port.waiting())[0]!);
        expect(await dora.port.waiting()).toEqual([]);
      }, 700_000);

      it("one class at its price: held until it is paid, and its price given back with a cancel in time; an open day costs nothing", async () => {
        const mara = await member("Mara Klein", {}, true);
        const s = await klass();
        const answer = await mara.port.mayBook(String(s["id"]), null);
        expect(answer.buy.dropIn).toMatchObject({ price: 34 });
        const done = await mara.port.book({ sessionId: String(s["id"]), forId: null, with: { dropIn: answer.buy.dropIn!.id }, spotId: null, price: 34, key: crypto.randomUUID() });
        expect(done.kind).toBe("pay");
        expect((await mine(mara, s))[0]).toMatchObject({ state: "held" });
        await payOnDemo(server, owner, (done as { url: string }).url);
        const paid = await until(async () => (await mine(mara, s)).find((b) => b.state === "booked"), "the paid place", 60_000, 500);
        // Adminium gives it back itself: nothing for the studio to do. (The demo service takes no refund, so none is seen to land.)
        expect(await mara.port.cancel(paid, await mara.port.mayCancel(paid), false)).toEqual({ byStudio: false });
        expect(Number((await row("bookings", paid.id))["to_give_back"])).toBe(0);
        const open = await klass({ class_type_id: at.openDay["id"] });
        expect((await mara.port.mayBook(String(open["id"]), null)).may).toBe("book");
      }, 300_000);

      it("a late cancel: told what it costs, a reason to show holds the fee back, and the desk's answer decides it", async () => {
        const [svenja, omar] = [await member("Svenja Paulsen", {}, true), await member("Omar Aziz", {}, true)];
        for (const m of [svenja, omar]) await joined(m);
        const soon = await klass({ at: now() + 5 * HOUR });
        const late = async (m: Member, reason: boolean) => {
          await books(m, soon);
          const [b] = await mine(m, soon);
          const cost = await m.port.mayCancel(b!);
          expect(cost).toMatchObject({ outcome: "late-fee", fee: 10, excusable: true });
          await expect(m.port.cancel(b!, { ...cost, outcome: "free" }, false)).rejects.toBeInstanceOf(Late);
          await m.port.cancel(b!, cost, reason);
          return until(async () => (await rows("fees")).find((f) => String(f["booking_id"]) === b!.id), "the fee", 60_000, 500);
        };
        const [excused, refused] = [await late(svenja, true), await late(omar, true)];
        expect([excused["state"], Number(excused["reason_open"]), Number(excused["still_charged"])]).toEqual(["waiting", 1, 1]);
        // Nobody types it to be paid while the reason waits, the owner included.
        expect((await owner.patch(`${url("fees")}/${String(excused["id"])}`, { values: { state: "unpaid" } })).status).not.toBe(200);
        await staff.desk.port.update("bookings", String(excused["booking_id"]), { excused: true });
        await staff.desk.port.update("bookings", String(refused["booking_id"]), { excuse_refused_at: iso(now()) });
        expect([Number((await row("fees", excused["id"]))["still_charged"]), Number((await row("fees", refused["id"]))["reason_open"])]).toEqual([0, 0]);
        expect((await rows("strikes")).filter((x) => [excused, refused].some((f) => f["booking_id"] === x["booking_id"])).map((x) => Number(x["counts"])).sort()).toEqual([0, 1]);
        // The second waives itself; the first is asked for once its time is over. An instructor excuses nobody.
        await later(now() + 31 * HOUR);
        await until(async () => ((await row("fees", excused["id"]))["state"] === "waived" && (await row("fees", refused["id"]))["state"] === "unpaid" ? true : undefined), "the fee let go, and the one asked for", 400_000, 3_000);
        const back = await enter(omar.row, true);
        expect((await back.port.wallet()).fees).toMatchObject([{ state: "unpaid", amount: 10 }]);
        // (No service takes real money here, and a fee is nobody's rehearsal: it is paid outside, and written down.)
        expect(await back.port.pay({ fee: String(refused["id"]) }).then(() => null, (error: unknown) => (error as { params?: { reason?: string } }).params?.reason)).toBe("off");
        // Paid is what its payments say: nobody writes it before one, the owner included.
        expect((await owner.patch(`${url("fees")}/${String(refused["id"])}`, { values: { state: "paid" } })).status).toBe(409);
        const made = await staff.desk.port.create("payments", { fee_id: String(refused["id"]), amount: 10, method: "till", till_receipt: "0418", paid_at: iso(now()) });
        expect(Number((await row("payments", made["id"]))["counts_for"])).toBe(Number(at.ottensen["id"]));
        await set("fees", refused["id"], { state: "paid" });
        expect(await row("fees", refused["id"])).toMatchObject({ state: "paid" });
      }, 700_000);

      it("a flat fee goes when its booking stops charging: the place taken again, or excused by the desk, also after the link went out", async () => {
        await set("settings", at.settings["id"], { fee_waive_hours: 1 });
        const late = [await member("Ute Eins", {}, true), await member("Ute Zwei", {}, true), await member("Ute Drei", {}, true)] as const;
        for (const m of late) await joined(m);
        const next = await member("Vera Eins", {}, true);
        await buys(next);
        const s = await klass({ at: now() + 8 * HOUR, places: 3 });
        for (const m of late) await books(m, s);
        for (const m of late) {
          const [b] = await mine(m, s);
          await m.port.cancel(b!, await m.port.mayCancel(b!), false);
        }
        const feeOf = async (m: Member) => (await rows("fees")).find((f) => String(f["payer_id"]) === String(m.row["id"]));
        const states = async () => Promise.all(late.map(async (m) => (await feeOf(m))?.["state"]));
        await until(async () => ((await states()).every((x) => x === "waiting") ? true : undefined), "the three fees", 60_000, 1_000);
        const isAt = async (want: string[], what: string) => until(async () => ((await states()).sort().join() === [...want].sort().join() ? true : undefined), what, 400_000, 4_000).catch(async (error: unknown) => {
          throw new Error(`${String(error)}\n${JSON.stringify([await states(), (await rows("bookings")).filter((b) => b["session_id"] === s["id"]).map((b) => [b["id"], b["state"], b["fills"], b["refilled"], b["charges_fee"]]), (await rows("fees")).map((f) => [f["booking_id"], f["state"], f["still_charged"], f["waive_until"]]), iso(now())])}`);
        });
        // Taken at once: no link ever goes.
        await books(next, s);
        await isAt(["waived", "waiting", "waiting"], "the fee of a place taken at once");
        // An hour after the class the links are out. Nobody books a class that is over, the desk included, and nobody writes by
        // hand that a place was taken: from here a fee goes only by an excuse.
        await later(now() + 10 * HOUR);
        await isAt(["unpaid", "unpaid", "waived"], "the links of the other two");
        const out = (await Promise.all(late.map(feeOf))).find((f) => f!["state"] === "unpaid")!;
        expect((await owner.patch(`${url("bookings")}/${String(out["booking_id"])}`, { values: { refilled: true } })).status).toBe(403);
        expect(await refusedWith(staff.desk.port.desk.book({ session: String(s["id"]), person: String(next.row["id"]), way: "pack" }))).toBe("started");
        await staff.desk.port.update("bookings", String(out["booking_id"]), { excused: true });
        await isAt(["unpaid", "waived", "waived"], "the first fee excused after its link went out");
        const open = (await Promise.all(late.map(feeOf))).find((f) => f!["state"] === "unpaid")!;
        await staff.desk.port.update("bookings", String(open["booking_id"]), { excused: true });
        await isAt(["waived", "waived", "waived"], "the last fee excused");
        expect((await rows("strikes")).filter((x) => late.some((m) => String(x["person_id"]) === String(m.row["id"]))).map((x) => Number(x["counts"]))).toEqual([0, 0, 0]);
        // None of the three was asked for money again after its fee went.
        const letters = (await rows("outbox")).filter((o) => o["kind"] === "fee" && late.some((m) => String(o["person_id"]) === String(m.row["id"])));
        expect(letters.length).toBeLessThanOrEqual(2);
        await set("settings", at.settings["id"], { fee_waive_hours: 24 });
      }, 1_500_000);

      it("a class called off by its manager gives everybody everything back, and the other location's manager can't", async () => {
        const pia = await member("Pia Lorenz", {}, true);
        await buys(pia);
        const s = await klass();
        await books(pia, s);
        await expect(staff.other.port.update("sessions", String(s["id"]), { state: "cancelled" })).rejects.toThrow();
        await staff.manager.port.update("sessions", String(s["id"]), { state: "cancelled", change_note: "The heating is out." });
        await until(async () => ((await mine(pia, s))[0]?.state === "class_cancelled" ? true : undefined), "the booking closed", 120_000, 1_000);
        await until(async () => ((await pia.port.wallet()).packs[0]!.left === 5 ? true : undefined), "the class back on the pack", 30_000, 500);
        expect((await rows("strikes")).some((x) => x["person_id"] === pia.row["id"])).toBe(false);
      }, 300_000);

      it("a guardian adds a child, joins and books for them, and sees children's classes that no stranger sees", async () => {
        const jana = await member("Jana Weber", {}, true);
        const s = await klass({ class_type_id: at.kids["id"] });
        const day = dayIn(String(s["starts_at"]), ZONE);
        const shown = async (m: Member) => (await m.port.sessions(day, day)).some((x: Session) => x.id === String(s["id"]));
        expect(await shown(jana)).toBe(false);
        await jana.port.addChild("Paula Weber", "2019-05-02");
        const paula = (await jana.port.me())!.children[0]!;
        expect(paula).toMatchObject({ name: "Paula Weber", born: "2019-05-02", age: 7 });
        expect(await shown(jana)).toBe(true);
        const m = await joined(jana, at.dance, true, paula.id);
        expect(m).toMatchObject({ forName: "Paula", plan: "Kids Dance" });
        expect((await rows("memberships")).find((x) => String(x["person_id"]) === paula.id)).toMatchObject({ payer_id: jana.row["id"] });
        const booked = await books(jana, s, paula.id);
        expect(booked.forId).toBe(paula.id);
        const kept = (await rows("bookings")).find((b) => String(b["id"]) === booked.id)!;
        expect([String(kept["person_id"]), String(kept["booked_by_id"]), String(kept["payer_id"]), Number(kept["pays_themself"])]).toEqual([paula.id, String(jana.row["id"]), String(jana.row["id"]), 0]);
        expect(kept["payer_link_id"]).not.toBeNull();
        // Nobody else's child: no class, no booking, no birthday.
        const eve = await member("Eve Fremd", {}, true);
        await expect(eve.port.mayBook(String(s["id"]), paula.id)).rejects.toThrow();
        expect(await shown(eve)).toBe(false);
        // Who may act for a child changes only right after a sign-in: ten minutes on, Adminium asks for the code again.
        await later(now() + 11 * 60_000);
        await expect(jana.port.addChild("Pia Weber", "2020-01-01")).rejects.toMatchObject({ problem: "step-up" });
        Object.assign(jana, await enter(jana.row, true));
        // An adult is no child, and a pack bought for her is spent by her alone.
        expect(await refusedWith(jana.port.addChild("Otto Weber", "1970-01-01"))).toBe("ask");
        expect(await buys(jana, at.five, true, paula.id)).toMatchObject({ forName: "Paula", left: 5 });
        const [order] = (await rows("orders")).filter((o) => o["person_id"] === jana.row["id"]);
        expect([String(order!["for_person_id"]), String(order!["bought_by_id"])]).toEqual([paula.id, String(jana.row["id"])]);
        expect((await jana.port.mayBook(String((await klass())["id"]), null)).holdings).toEqual([]);
      }, 420_000);

      it("a teenager signs in by their own mail, books with what a guardian bought, and buys nothing", async () => {
        const ruth = await member("Ruth Kern", {}, true);
        await ruth.port.addChild("Lotta Kern", "2010-04-22");
        const lotta = (await ruth.port.me())!.children[0]!;
        await ruth.port.sign(1, "Ruth Kern", lotta.id);
        await buys(ruth, at.five, true, lotta.id);
        const email = `lotta.kern.${engine}@fitness-members.dev`;
        // Given to a wrong address first, and taken back while nobody used it.
        await ruth.port.inviteTeen(lotta.id, `somebody.else.${engine}@fitness-members.dev`);
        expect((await ruth.port.me())!.children[0]!.login).toMatchObject({ state: "invited" });
        await ruth.port.takeBackLogin(lotta.id);
        expect((await ruth.port.me())!.children[0]!.login).toEqual({ state: "none" });
        await ruth.port.inviteTeen(lotta.id, email);
        const { memberPage } = await import("../testing/member.ts");
        const invitation = () => until(async () => (await mailsTo(server, email)).at(-1), "the invitation", 60_000, 500);
        await invitation();
        // She types her address at the sign-in instead of opening it: nobody is made for it, and the invitation comes again.
        const known = (await mailsTo(server, email)).length;
        await later(now() + 65_000);
        await (await memberPage(server, undefined, offset())).port.sendCode(email, "en-US");
        await until(async () => ((await mailsTo(server, email)).length > known ? true : undefined), "the invitation again", 60_000, 500);
        expect((await rows("people")).filter((p) => p["email"] === email)).toEqual([]);
        const letter = await invitation();
        const token = /#([A-Za-z0-9_-]{20,}[^\s"<&]*)/.exec(letter.text)?.[1];
        expect(token, letter.text).toBeDefined();
        const page = await memberPage(server, undefined, offset());
        expect(await page.port.openLink(token!)).toBe(true);
        const her = (await page.port.me())!;
        expect(her).toMatchObject({ id: lotta.id, paidBy: "Ruth" });
        // From then on the address signs her in by itself.
        await later(now() + 65_000);
        expect((await (await signedIn(server, email, "en-US", undefined, offset())).port.me())?.id).toBe(lotta.id);
        const m: Member = { row: { id: lotta.id }, ...page };
        const s = await klass();
        expect((await books(m, s)).way).toBe("pack");
        expect((await page.port.joinTerms({ what: { plan: String(at.unlimited["id"]) }, forId: null }))!.minor).toBe(true);
        await expect(page.client.createTree(Object.keys((await page.client.config()).refs).find((r) => /orders_verified$/.test(r))!, { values: { early_use: true, client_key: crypto.randomUUID() }, children: { order_lines: [{ values: { pack_product_id: at.five["id"] } }] } })).rejects.toMatchObject({ code: "PUBLIC_BUYER_REFUSED" });
      }, 420_000);

      it("without the tick a membership starts on the fifteenth day, books nothing before, and is taken back", async () => {
        const hannah = await member("Hannah Graf", {}, true);
        const start = dayIn(iso(now() + 15 * DAY), ZONE);
        const m = await joined(hannah, at.unlimited, false);
        expect(m).toMatchObject({ state: "scheduled", startsOn: start, paidThrough: null });
        expect(m.firstCharge?.on).toBe(start);
        const s = await klass({ at: now() + 4 * DAY });
        expect(await hannah.port.mayBook(String(s["id"]), null)).toMatchObject({ holdings: [], refusal: { why: "scheduled", startsOn: start } });
        const [back] = await hannah.port.withdrawable();
        expect(back).toMatchObject({ kind: "membership" });
        await hannah.port.withdraw(back!, "Hannah Graf", String(hannah.row["email"]), "en-US");
        await until(async () => ((await rows("memberships")).find((x) => x["person_id"] === hannah.row["id"])!["ended_at"] !== null ? true : undefined), "the membership ended", 60_000, 500);
      }, 300_000);

      it("a pause: its dates, its fee and the later end of the term said first, booked once it is paid, and taken back", async () => {
        const daniel = await member("Daniel Kurz", {}, true);
        const m = await joined(daniel);
        expect(m.actions).toContain("pause");
        const may = await daniel.port.mayPause(m.id);
        expect(may).toMatchObject({ left: 2, fee: 15, movesTerm: true, lengths: [{ periods: 1 }, { periods: 2 }] });
        const { url: page } = await daniel.port.pause(m.id, 1);
        expect((await rows("pauses")).at(-1)).toMatchObject({ state: "unpaid" });
        await payOnDemo(server, owner, page!);
        await until(async () => ((await daniel.client.memberships.mine()).memberships[0]?.pause?.state === "booked" ? true : undefined), "the pause booked", 60_000, 500);
        const [paused] = (await daniel.port.wallet()).memberships as [Awaited<ReturnType<typeof daniel.port.wallet>>["memberships"][number]];
        expect(paused.actions).toContain("resume");
        expect(paused.pause).toMatchObject({ from: may.startsOn, until: may.lengths[0]!.until });
        const inside = await klass({ at: Date.parse(`${may.startsOn}T10:00:00Z`) + 3 * DAY });
        expect((await daniel.port.mayBook(String(inside["id"]), null)).holdings).toEqual([]);
        await daniel.port.resume(m.id);
        expect((await daniel.port.wallet()).memberships[0]!.pause).toBeNull();
      }, 300_000);

      it("a pass: its code for its person alone, read at the desk and on the tablet of its own location, once", async () => {
        const [ines, bo] = [await member("Ines Rau", {}, true), await member("Bo Lund", {}, true)];
        for (const m of [ines, bo]) await buys(m);
        const s = await klass({ at: now() + 2 * HOUR });
        for (const m of [ines, bo]) await books(m, s);
        const [seat] = await mine(ines, s);
        expect((await ines.port.pass(null)).today).toMatchObject({ bookingId: seat!.id, code: null });
        await expect(bo.client.passes.of(seat!.id)).rejects.toThrow();
        const code = (await ines.client.passes.of(seat!.id)).code!;
        // Nobody on the staff reads it, the owner included.
        for (const c of [owner, staff.desk.caller]) expect(JSON.stringify(await rows("bookings", c))).not.toContain(code);
        expect(await staff.desk.port.desk.look(code, "")).toMatchObject({ ok: false, why: "early", person: { name: "Ines Rau" } });
        expect(await staff.kiosk.port.desk.kiosk()).toMatchObject({ on: true, studio: "Hafenlicht Studio", place: "Ottensen", rules: { version: 1 } });
        await later(now() + 70 * 60_000);
        expect((await (await enter(ines.row)).port.pass(null)).today?.code).toBe(code);
        expect(await staff.other.port.desk.look(code, "")).toMatchObject({ ok: false, why: "elsewhere", person: null });
        expect(await staff.desk.port.desk.look("ABCDEFGHJKLMNPQR", "")).toMatchObject({ ok: false, why: "unknown" });
        const greeted = await staff.kiosk.port.desk.look(code, "");
        expect(greeted).toMatchObject({ ok: true, first: "Ines", title: "Vinyasa Yoga", person: null });
        expect(await staff.kiosk.port.desk.look(code, "")).toMatchObject({ ok: false, why: "in", person: null });
        expect(await row("bookings", seat!.id)).toMatchObject({ state: "attended", came_by: "kiosk" });
        // At the desk by address, and let in by the desk's own hand.
        const his = await staff.desk.port.desk.look(String(bo.row["email"]), "");
        expect(his).toMatchObject({ ok: true, person: { name: "Bo Lund" } });
        await staff.desk.port.desk.letIn((his as { booking: string }).booking);
        expect(await row("bookings", (his as { booking: string }).booking)).toMatchObject({ state: "attended", came_by: "desk" });
        // Tablets switched off in the settings: this one shows so, and reads nothing.
        await set("settings", at.settings["id"], { kiosk_on: false });
        expect((await (await portOf(staff.kiosk.caller)).desk.kiosk()).on).toBe(false);
        await expect(staff.kiosk.port.desk.look(code, "")).rejects.toThrow();
        await set("settings", at.settings["id"], { kiosk_on: true });
      }, 420_000);

      it("the desk: books by exact address and what they hold, on a spot, and takes a price outside with its receipt", async () => {
        const { port } = staff.desk;
        const gil = await member("Gil Anders", { home_location_id: at.winterhude["id"] }, true);
        const s = await klass({ room_id: at.bikes["id"], places: 3 });
        expect(await port.desk.find(String(gil.row["email"]))).toMatchObject({ id: String(gil.row["id"]), name: "Gil Anders" });
        expect(await port.desk.find("nobody.at.all@fitness-members.dev")).toBeNull();
        const sheet = await port.desk.sheet(String(s["id"]), { exact: String(gil.row["email"]) });
        expect(sheet.spots).toHaveLength(3);
        expect(sheet.ways).toMatchObject([{ way: "single", canBook: true }]);
        expect(Number(sheet.ways[0]!.price)).toBe(34);
        const done = await port.desk.book({ session: String(s["id"]), person: sheet.person.id, way: "single", spot: sheet.spots![1]!.id, pays: { by: "till", receipt: "0417" } });
        const kept = await until(async () => { const b = await row("bookings", done.booking); return Number(b["due"]) === 0 ? b : undefined; }, "the price paid", 20_000, 300);
        expect([kept["spot_name"], Number(kept["paid_by_hand"]), kept["channel"]]).toEqual(["B2", 34, "desk"]);
        await port.desk.moveSpot({ session: String(s["id"]), person: sheet.person.id, spot: sheet.spots![0]!.id });
        expect((await row("bookings", done.booking))["spot_name"]).toBe("B1");
        // Given up in time: what the studio took itself, it gives back itself, and says so.
        await port.desk.giveUp({ session: String(s["id"]), person: sheet.person.id });
        expect(Number((await row("bookings", done.booking))["to_give_back"])).toBe(34);
        await port.update("bookings", done.booking, { given_back_at: iso(now()) });
        expect(Number((await row("bookings", done.booking))["to_give_back"])).toBe(0);
        // No booking typed by hand, by anybody; and nobody of the other location books here.
        expect((await owner.post(url("bookings"), { values: { session_id: s["id"], person_id: gil.row["id"], way: "free" } })).status).toBe(403);
        expect(await refusedWith(staff.other.port.desk.sheet(String(s["id"]), { exact: String(gil.row["email"]) }))).not.toBe("nothing refused");
        await expect(staff.anna.port.desk.book({ session: String(s["id"]), person: sheet.person.id })).rejects.toThrow();
      }, 300_000);

      it("a purchase the desk prepared is ticked and paid by its buyer, and by nobody else", async () => {
        const [uma, zoe] = [await member("Uma Frost", {}, true), await member("Zoe Stern", {}, true)];
        expect(await staff.desk.port.desk.prepare({ person: String(uma.row["id"]), pack: String(at.five["id"]) })).toEqual({ sentTo: String(uma.row["email"]) });
        const order = (await rows("orders")).find((o) => String(o["person_id"]) === String(uma.row["id"]))!;
        expect(order).toMatchObject({ channel: "link", state: "open", early_use: false });
        const link = { what: { link: String(order["id"]) }, forId: null };
        const letter = await until(async () => (await mailsTo(server, String(uma.row["email"]))).find((m) => m.text.includes(`join/l-${String(order["id"])}`)), "the mail with its link", 60_000, 1_000);
        expect(letter.text).toContain("€120.00");
        expect(await zoe.port.joinTerms(link)).toBeNull();
        expect(await uma.port.joinTerms(link)).toMatchObject({ kind: "pack", price: 120, asksEarly: true, prepared: { at: expect.any(String) as string } });
        // Her ticks are kept. (No service takes real money here, and what the desk prepared is no rehearsal: it is paid outside.)
        expect(await refusedWith(uma.port.join(link, { service: null, early: true, signature: null, health: null }))).toBe("ask");
        expect(await row("orders", order["id"])).toMatchObject({ early_use: true, knows_used_up: true });
        await staff.desk.port.create("payments", { order_id: String(order["id"]), amount: 120, method: "bank", paid_at: iso(now()) });
        await set("orders", order["id"], { state: "paid" });
        const pack = await until(async () => (await uma.port.wallet()).packs[0], "the pack", 60_000, 500);
        expect(pack).toMatchObject({ left: 5, state: "ready" });
        // Agreed to and paid for, the ticks stay.
        const refs = (await uma.client.config()).refs;
        const answer = Object.entries(refs).find(([name, r]) => /orders_verified/.test(name) && r.actions.includes("update"))![0];
        await expect(uma.client.update(answer, String(order["id"]), { early_use: false })).rejects.toThrow();
      }, 300_000);

      it("a weekly class: seen before a save, moved by its manager alone, and closed days that are one location's", async () => {
        const { port } = staff.manager;
        const made = await port.create("timetable_slots", { class_type_id: String(at.yoga["id"]), room_id: String(at.hall["id"]), weekday: "wed", starts: "06:00", minutes: 50, places: 9, from_on: dayIn(iso(now()), ZONE), instructor_id: String(at.anna["id"]) });
        const of = async () => (await rows("sessions")).filter((x) => String(x["slot_id"]) === String(made["id"]) && x["state"] === "planned").sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"])));
        const classes = await until(async () => { const list = await of(); return list.length >= 2 ? list : undefined; }, "the weekly classes", 90_000, 1_000);
        for (const c of ["opens_at", "cancel_until", "list_cutoff_at", "online_places"]) expect(classes[0]![c], c).not.toBeNull();
        const seen = await port.desk.previewSlot({ starts: "06:30" }, String(made["id"]));
        expect(seen.counts.moved).toBe(classes.length);
        await expect(staff.other.port.desk.previewSlot({ starts: "06:30" }, String(made["id"]))).rejects.toThrow();
        await port.update("timetable_slots", String(made["id"]), { starts: "06:30" });
        await until(async () => ((await of()).every((x) => new Date(String(x["starts_at"])).getUTCMinutes() === 30) ? true : undefined), "the classes moved", 90_000, 1_000);
        // Another location's room would make the class that location's.
        await expect(port.update("timetable_slots", String(made["id"]), { room_id: String(at.loft["id"]) })).rejects.toThrow();
        expect((await port.rows("rooms")).map((r) => r["name"]).sort()).toEqual(["Bikes", "Hall"]);
        const first = dayIn(String(classes[0]!["starts_at"]), ZONE);
        await expect(port.create("closures", { from_on: first, to_on: first, reason: "Everywhere", active: true })).rejects.toThrow();
        await expect(port.create("closures", { from_on: first, to_on: first, reason: "Everywhere", active: true, everywhere: true })).rejects.toThrow();
        expect((await port.desk.previewClosure({ location_id: String(at.ottensen["id"]), from_on: first, to_on: first, reason: "Repairs", active: true }, null)).counts.removed).toBeGreaterThan(0);
        await port.create("closures", { location_id: String(at.ottensen["id"]), from_on: first, to_on: first, reason: "Repairs", active: true });
        await until(async () => ((await of()).length === classes.length - 1 ? true : undefined), "the closed day's class gone", 90_000, 1_000);
      }, 420_000);

      it("a stand-in: by the desk or the manager of the class, somebody who teaches there, and never by an instructor", async () => {
        const s = await klass({ instructor_id: at.anna["id"] });
        const id = String(s["id"]);
        await expect(staff.anna.port.update("sessions", id, { instructor_id: String(at.felix["id"]) })).rejects.toThrow();
        await expect(staff.other.port.update("sessions", id, { instructor_id: String(at.felix["id"]) })).rejects.toThrow();
        await expect(staff.desk.port.update("sessions", id, { instructor_id: String(at.greta["id"]) })).rejects.toMatchObject({ details: { reason: "not-there" } });
        await staff.desk.port.update("sessions", id, { instructor_id: String(at.felix["id"]), usual_instructor_id: String(at.anna["id"]) });
        expect(await row("sessions", id)).toMatchObject({ substitute: 1 });
        expect((await staff.felix.port.rows("sessions")).some((x) => x["id"] === id)).toBe(true);
        expect((await staff.anna.port.rows("sessions")).some((x) => x["id"] === id)).toBe(false);
      }, 120_000);

      it("health answers: under their own consent, read by whoever teaches the next class and by nobody else, gone when taken back", async () => {
        const words = { "en-US": "I agree that Hafenlicht Studio may use my answers so the instructor can adapt exercises for me." };
        const definition = { v: 1, kind: "health", languages: ["en-US"], defaultLanguage: "en-US", title: { "en-US": "Health" }, questions: [{ id: "q1", kind: "long", label: { "en-US": "What should your instructor know?" } }], ending: { kind: "words", words: { "en-US": "Thank you." } }, health: { app: KEY, consent: words, version: 1 } };
        await make("forms_forms", { id: "health-1", name: "Health", slug: "health-fitness", kind: "health", definition, settings: {} });
        // Published, as the Forms page does it.
        await set("forms_forms", "health-1", { state: "live", published: { definition, settings: {} }, published_at: iso(now()) });
        const SAID = "A MADE-UP ANSWER 7319";
        const sara = await member("Sara Blum", {}, true);
        await buys(sara);
        const s = await klass({ at: now() + 20 * HOUR, instructor_id: at.anna["id"] });
        await books(sara, s);
        const asked = (await sara.port.health(null))!;
        expect(asked).toMatchObject({ given: null, stop: null, form: { version: 1, questions: [{ id: "q1", kind: "long" }] } });
        expect(await sara.port.saveHealth({ q1: SAID }, 1, asked.form!.language, null)).toBe("kept");
        expect((await sara.port.health(null))!.given).toMatchObject({ lines: [{ question: "What should your instructor know?", answer: SAID }], waiting: false });
        const id = String(sara.row["id"]);
        expect(await staff.anna.port.desk.shares(String(s["id"]))).toEqual([id]);
        expect((await staff.anna.port.desk.health(id, String(s["id"]))).lines).toEqual([{ question: "What should your instructor know?", answer: SAID }]);
        const answer = (await rows("health_consents"))[0]!["answer_id"];
        for (const who of ["felix", "manager", "desk", "other"] as const) {
          expect([who, (await staff[who].port.desk.shares(String(s["id"])).catch(() => []))]).toEqual([who, []]);
          await expect(staff[who].port.desk.health(id, String(s["id"])), who).rejects.toThrow();
          expect([403, 404], who).toContain((await staff[who].caller.get(`${url("forms_health_answers")}/${String(answer)}`)).status);
        }
        // Let in, and during the class: still there, and one marked as missed by mistake too.
        await later(Date.parse(String(s["starts_at"])) - 20 * 60_000);
        const his = await staff.desk.port.desk.look(String(sara.row["email"]), "");
        await staff.desk.port.desk.letIn((his as { booking: string }).booking);
        expect((await staff.anna.port.desk.health(id, String(s["id"]))).lines).toHaveLength(1);
        expect(await staff.anna.port.desk.shares(String(s["id"]))).toEqual([id]);
        // It goes with the class: the stand-in reads it, and whoever they stand in for no longer does.
        await staff.manager.port.update("sessions", String(s["id"]), { instructor_id: String(at.felix["id"]), usual_instructor_id: String(at.anna["id"]) });
        expect((await staff.felix.port.desk.health(id, String(s["id"]))).lines[0]!.answer).toBe(SAID);
        await expect(staff.anna.port.desk.health(id, String(s["id"]))).rejects.toThrow();
        const back = await enter(sara.row);
        await back.port.dropHealth(null);
        expect((await back.port.health(null))!.given).toBeNull();
        expect(await rows("health_consents")).toEqual([]);
        await expect(staff.felix.port.desk.health(id, String(s["id"]))).rejects.toThrow();
      }, 300_000);

      /** The mails that lead to a request's page: a rehearsal's go to whoever rehearses, whoever they are written to. */
      const wayToSend = async (asked: Row, payer: Member) => {
        expect(asked["payer_email"]).toBe(payer.row["email"]);
        return (await mailsTo(server, ADMIN.email)).filter((m) => new RegExp(`/proof/${String(asked["id"])}(?!\\d)`).test(m.text));
      };

      it("a serious reason: the owner alone reads it and its proof, others learn that one waits, and the decision deletes the file", async () => {
        const peter = await member("Peter Hahn", {}, true);
        const held = await joined(peter);
        // By letter, as staff write it down: the page's own form cancels no membership of a rehearsal.
        ok(await owner.post("/api/v1/payments/memberships/action", { id: held.id, action: "record-cancel", receivedAt: iso(now()), kind: "extraordinary", reason: "I can no longer train.", endsOn: null, locale: "en-US" }));
        const asked = await until(async () => (await rows("serious_requests")).find((r) => String(r["person_id"]) === String(peter.row["id"])), "the request", 60_000, 500);
        expect(asked).toMatchObject({ state: "open" });
        expect(JSON.stringify(asked)).not.toContain("no longer train");
        const page = (await peter.port.proof(String(asked["id"])))!;
        expect(page).toMatchObject({ state: "open", plan: "Unlimited" });
        // One mail, to the address the membership has for its payer, with the way to that page and without the reason.
        const letter = await until(async () => (await wayToSend(asked, peter))[0], "the mail with the way to send it", 90_000, 1_000);
        expect(letter.text + letter.html + letter.subject).not.toContain("no longer train");
        const pdf = new File([new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF")], "letter.pdf", { type: "application/pdf" });
        expect(await peter.port.sendProof(String(asked["id"]), pdf)).toMatchObject({ state: "sent", file: { name: "letter.pdf" } });
        const ownerPort = await portOf(owner);
        const [request] = await ownerPort.desk.requests();
        expect(request).toMatchObject({ reason: "I can no longer train.", state: "open" });
        const proof = (await ownerPort.desk.proof(request!.id))!;
        expect((await proof.open()).size).toBeGreaterThan(10);
        expect(await staff.manager.port.desk.waitingRequests()).toBe(1);
        for (const who of ["manager", "desk"] as const) {
          await expect(staff[who].port.desk.requests(), who).rejects.toThrow();
          expect((await staff[who].port.desk.proof(request!.id).catch(() => null)), who).toBeNull();
        }
        await ownerPort.desk.decide(request!.id, { accept: true, end: "now" });
        await until(async () => ((await row("serious_requests", asked["id"]))["state"] === "decided" ? true : undefined), "the decision told", 60_000, 500);
        expect(await ownerPort.desk.proof(request!.id)).toBeNull();
        expect((await peter.port.proof(String(asked["id"])))!.state).toBe("decided");
        expect(await wayToSend(asked, peter)).toHaveLength(1);
      }, 300_000);

      it("for a child's membership the payer is written to, and opens the page; nobody else does", async () => {
        const jo = await member("Jo Falk", {}, true);
        const other = await member("Ina Moos", {}, true);
        await jo.port.addChild("Nele Falk", "2017-03-09");
        const child = await until(async () => (await rows("people")).find((r) => r["name"] === "Nele Falk"), "the child", 30_000, 500);
        const own = await joined(jo);
        const held = await joined(jo, at.dance, true, String(child["id"]));
        expect(own.id).not.toBe(held.id);
        ok(await owner.post("/api/v1/payments/memberships/action", { id: held.id, action: "record-cancel", receivedAt: iso(now()), kind: "extraordinary", reason: "We are moving to Rome.", endsOn: null, locale: "en-US" }));
        const asked = await until(async () => (await rows("serious_requests")).find((r) => String(r["person_id"]) === String(child["id"])), "the request", 60_000, 500);
        expect(String(asked["payer_id"])).toBe(String(jo.row["id"]));
        const letter = await until(async () => (await wayToSend(asked, jo))[0], "the payer's mail", 90_000, 1_000);
        expect(letter.text + letter.html).not.toContain("Rome");
        expect(await jo.port.proof(String(asked["id"]))).toMatchObject({ state: "open", plan: "Kids Dance" });
        expect(await other.port.proof(String(asked["id"]))).toBeNull();
        const pdf = new File([new TextEncoder().encode("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF")], "letter.pdf", { type: "application/pdf" });
        expect(await jo.port.sendProof(String(asked["id"]), pdf)).toMatchObject({ state: "sent" });
        await expect(other.port.sendProof(String(asked["id"]), pdf)).rejects.toThrow();
      }, 300_000);

      it("public holidays are there to copy, and a member's own classes in a calendar of their own", async () => {
        const { calendar, days } = await staff.manager.port.desk.holidays();
        expect(calendar).toBe("DE");
        expect(days.length).toBeGreaterThan(5);
        await said(staff.manager.port.create("closures", { location_id: String(at.ottensen["id"]), from_on: days.at(-1)!.day, to_on: days.at(-1)!.day, reason: days.at(-1)!.name, active: true, holiday_id: Number(days.at(-1)!.id) }));
        const kim = await member("Kim Ostwald", {}, true);
        await buys(kim);
        await books(kim, await klass());
        const link = await kim.port.feed();
        const read = async (address: string) => { const res = await fetch(address.replace(/^webcal/, "http")); return { status: res.status, text: await res.text() }; };
        expect((await read(link)).text).toContain("Vinyasa Yoga");
        const next = await kim.port.resetFeed();
        expect(next).not.toBe(link);
        expect((await read(link)).status).not.toBe(200);
      }, 300_000);
    }),
  );
});
