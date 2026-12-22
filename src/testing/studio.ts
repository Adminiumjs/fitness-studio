/**
 * A SMALL STUDIO ON A REAL SERVER, for the files that stand before its doors as the people do: a member, a guardian, a
 * teenager, the front desk, a manager of this location and of the other one, an instructor, and the tablet, each through the
 * app's own two sides.
 *
 * On a Monday morning of the server's own clock. Offers, Forms, the holiday calendars and Earnings are installed beside the app
 * (`ADD_ONS_REPO`, one checkout or several, `a:b`); money is Adminium's demo service. Each file has a studio of its own, so
 * the files run beside each other.
 */
import { afterAll, beforeAll, expect } from "vitest";

import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import type { PublicClient } from "@adminiumjs/public-client";

import { Refused, type Booking, type MemberPort } from "../data/port.ts";
import { KEY } from "../manifest/build.ts";
import { DeskRefused } from "../staff/desk.ts";
import { liveStaff } from "../staff/live.ts";
import type { StaffPort } from "../staff/port.ts";
import { addOnBundle, appBundle, boot, Caller, missing, missingAddOns, ok, until, type Bundle, type Engine, type Server } from "./contract-harness.ts";
import { joinOnDemo, payOnDemo, signedIn } from "./member.ts";

const ADD_ONS = ["offers", "forms", "holiday-calendars", "earnings"];
/** Why it can't run here, or null. */
export const why = missing() ?? missingAddOns(...ADD_ONS);
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
/** Each file takes four ports from its own place after `DOORS_PORT_BASE` (5081). */
export const PORT_BASE = Number(process.env["DOORS_PORT_BASE"] ?? 5081);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
export const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const PREFIX = `${KEY}_`;
/** Monday 11 January 2027, 10:00 in Hamburg. */
export const NOW = Date.parse("2027-01-11T09:00:00Z");
export const [HOUR, DAY] = [3_600_000, 86_400_000];
export const ZONE = "Europe/Berlin";
export type Row = Record<string, unknown>;
export interface Member { row: Row; port: MemberPort; client: PublicClient }

/** Opens the studio before the file's tests and closes it after. Call it inside a `describe`. */
export function studioOn(engine: Engine, name: string, port: number) {
  const base = `http://127.0.0.1:${String(port)}`;
  let booted: Server | null = null;
  const up = (): Server => { if (booted === null) throw new Error("the server is not up yet"); return booted; };
  /** Handed out before it is up, so that a file's tests can name it. */
  const server: Server = { get base() { return base; }, get sink() { return up().sink; }, log: () => booted?.log() ?? "", setClock: (to) => up().setClock(to), stop: async () => booted?.stop() };
  const owner = new Caller(base, { origin: base });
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
    booted = await boot(engine, port, `fit_${name}_${engine}${SUFFIX}`, { CONTRACT_NOW: String(NOW) });
    [clock, setAt] = [NOW, Date.now()];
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
    ids = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith(PREFIX) || /^(forms|offers|earnings)_/.test(t.name)).map((t) => [t.name.replace(PREFIX, ""), t.id]));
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
    const odd = server.log().split("\n").filter((line) => /"level":(50|60)/.test(line));
    if (odd.length > 0) console.warn(engine, "errors in the server's log:", odd.length, odd.slice(0, 4).join("\n").slice(0, 3000));
    await booted?.stop();
  });
  return { server, owner, at, staff, now, later, iso, offset, url, rows, row, make, set, klass, person, enter, member, joined, buys, books, mine, said, refusedWith, portOf };
}
