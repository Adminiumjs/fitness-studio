/**
 * FITNESS STUDIO'S CONTRACT WITH ADMINIUM, ON EVERY ENGINE.
 *
 * This repo's own `manifest.json` and sample, installed on a BUILT Adminium on SQLite, PostgreSQL and MySQL:
 *
 *   1. the plan: installable, the add-ons it suggests offered and none of them needed;
 *   2. the install from nothing: every table made, no rule skipped;
 *   3. the sample added: every table holds the bundle's rows, and what Adminium works out is what the sample says;
 *   4. strangers read no staff table, and may send a withdrawal;
 *   5. each role reaches its own location or its own classes, and no pay;
 *   6. the rules that hold already: places, spots, one booking a person, the cut-off, marks and fees, one instructor;
 *   7. the words an owner changes in Translations, on the pages at once and after an update;
 *   8. the update with nothing changed, and the sample removed.
 *
 * It runs where an Adminium checkout with its built server and dashboard is (`ADMINIUM_REPO`), and says why it skipped when
 * it is not; `ADMINIUM_REQUIRE_CONTRACT=1` makes that a failure. PostgreSQL and MySQL run with `TEST_POSTGRES_URL` and
 * `TEST_MYSQL_URL`. It takes four ports from `CONTRACT_PORT_BASE` (5041).
 */
import { randomBytes } from "node:crypto";

import { parseStaffConfig } from "@adminiumjs/app-kit/staff";
import { createPublicClient } from "@adminiumjs/public-client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { liveSource } from "../data/live.ts";
import { TooMany } from "../data/port.ts";
import { rawCalls } from "../data/raw.ts";
import { buildSample, sampleRows } from "../data/sample.ts";
import { drawnMoment } from "../data/sample-sql.ts";
import { linked } from "../data/worked.ts";
import { dayIn } from "../i18n/format.ts";
import type { Language } from "../i18n/locale.ts";
import { MESSAGES } from "../i18n/messages.ts";
import { KEY, VERSION } from "../manifest/build.ts";
import { TABLES } from "../manifest/tables.ts";
import { saveSettings, settingsThere } from "../screens/staff/Settings.tsx";
import { BEFORE_SETTINGS, placesOf } from "../staff/facts.ts";
import { liveStaff } from "../staff/live.ts";
import type { StaffPort } from "../staff/port.ts";
import { figuresOf, recordsOf } from "../staff/reports.ts";
import { appBundle, boot, Caller, ENGINES, missing, ok, serverVersion, skinBundle, until, type Engine, type Server } from "../testing/contract-harness.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["CONTRACT_PORT_BASE"] ?? 5041);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const PREFIX = `${KEY}_`;
type Data = Record<string, unknown>;
/** Another moment for the server to start at (epoch ms), to add the sample on another day of the week. For the steps up to its rows (`-t`). */
const STARTS = process.env["CONTRACT_NOW"];
const NEXT = VERSION.replace(/\d+$/, (n) => String(Number(n) + 1));

interface Install { server: Server; owner: Caller; connectionId: string; tableIds: Record<string, string> }

const data = (at: Install, ref: string) => `/api/v1/data/${at.connectionId}/${encodeURIComponent(at.tableIds[ref]!)}`;
async function rowsOf(at: Install, ref: string, caller: Caller = at.owner): Promise<Data[]> {
  const out: Data[] = [];
  for (let offset = 0; ; offset += 200) {
    const page = ok(await caller.get<{ data: Data[] }>(`${data(at, ref)}?limit=200&offset=${String(offset)}`)).data;
    out.push(...page);
    if (page.length < 200) return out;
  }
}
const create = (at: Install, ref: string, values: Data, caller: Caller = at.owner) => caller.post<{ data: Data }>(data(at, ref), { values });
const change = (at: Install, ref: string, id: unknown, values: Data, caller: Caller = at.owner) => caller.patch<{ data: Data }>(`${data(at, ref)}/${String(id)}`, { values });
const iso = (hours: number) => new Date(Math.floor(Date.now() / 60_000) * 60_000 + hours * 3_600_000).toISOString();

describe.skipIf(why !== null)(`the contract with a built Adminium${why === null ? ` (${serverVersion()})` : `, skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let at: Install;
      let booted = 0;
      let before: Record<string, number> = {};
      /** The sample as it stands on the day and at the hour it is added. */
      let sample = sampleRows();

      beforeAll(async () => {
        const server = await boot(engine as Engine, PORT_BASE, `fit_contract_${engine}${SUFFIX}`, STARTS === undefined ? {} : { CONTRACT_NOW: STARTS });
        booted = Date.now();
        const owner = new Caller(server.base, { origin: server.base });
        await owner.signIn(ADMIN.email, ADMIN.password);
        const connections = ok(await owner.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections"));
        const connectionId = connections.connections.find((c) => c.name === "northwind")!.id;
        ok(await owner.patch(`/api/v1/connections/${connectionId}`, { timezone: "Europe/Berlin", currency: "EUR" }));
        at = { server, owner, connectionId, tableIds: {} };
      }, 240_000);
      afterAll(async () => {
        await at?.server.stop();
      });

      const counts = async () => {
        const out: Record<string, number> = {};
        for (const ref of Object.keys(at.tableIds).sort()) out[ref] = (await rowsOf(at, ref)).length;
        return out;
      };
      const upload = async (bundle: { buffer: Buffer; integrity: string }) => {
        const reply = await at.owner.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(bundle.integrity)}`, bundle.buffer);
        expect([200, 201], JSON.stringify(reply.body).slice(0, 800)).toContain(reply.status);
      };

      it("plans the install: installable, no add-on needed", async () => {
        const app = appBundle();
        await upload(app);
        const plan = ok(await at.owner.post<{ plan: { installable: boolean; addOns: { key: string; need: string }[] } }>("/api/v1/apps/plan", { key: app.key, version: app.version, connectionId: at.connectionId })).plan;
        expect(plan.installable, JSON.stringify(plan).slice(0, 1500)).toBe(true);
        for (const addOn of plan.addOns) expect(addOn.need, addOn.key).not.toBe("requires");
      }, 120_000);

      it("installs from nothing: every table made, no rule skipped", async () => {
        const app = appBundle();
        const body = { key: app.key, version: app.version, connectionId: at.connectionId };
        const plan = ok(await at.owner.post<{ plan: { checksum: string } }>("/api/v1/apps/plan", body)).plan;
        const installed = ok(await at.owner.post<{ rules: { skipped: unknown[] } }>("/api/v1/apps/install", { ...body, planChecksum: plan.checksum }));
        expect(JSON.stringify(installed.rules.skipped)).toBe("[]");
        const schema = ok(await at.owner.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${at.connectionId}/schema`));
        at.tableIds = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith(PREFIX)).map((t) => [t.name.slice(PREFIX.length), t.id]));
        expect(Object.keys(at.tableIds).sort()).toEqual(TABLES.map((t) => t.ref).sort());
      }, 240_000);

      it("adds Hafenlicht Studio: every table holds the bundle's rows", async () => {
        const started = Date.now();
        sample = sampleRows(drawnMoment(STARTS === undefined ? started : Number(STARTS) + started - booted, buildSample()));
        const { jobId } = ok(await at.owner.post<{ jobId: string }>(`/api/v1/apps/${KEY}/sample-data`));
        const job = await until(async () => {
          // SQLite writes on the server's own thread: while it does, a question may go unanswered and is asked again.
          const reply = await at.owner.get<{ data: { status: string; lastError?: string } }>(`/api/v1/jobs/${jobId}`).catch(() => null);
          if (reply === null) return undefined;
          const found = ok(reply).data;
          return found.status === "succeeded" || found.status === "failed" ? found : undefined;
        }, "the sample to be added", 600_000, 1_000);
        expect(job.lastError ?? null, job.lastError).toBeNull();
        console.info(`[contract] ${engine}: the sample took ${String(Math.round((Date.now() - started) / 1000))} s`);
        before = await counts();
        // Adminium makes the coming weeks' classes from the timetable meanwhile, on its own minute.
        for (const [ref, n] of Object.entries(before)) if (ref === "sessions") expect(n, ref).toBeGreaterThanOrEqual(sample.get(ref)!.length); else expect(n, ref).toBe(sample.get(ref)?.length ?? 0);
      }, 700_000);

      it("works out what the sample says: every copy, formula and total", async () => {
        const wrong: string[] = [];
        for (const table of TABLES) {
          const said = sample.get(table.ref);
          if (said === undefined) continue;
          const worked = table.columns.filter((c) => ["formula", "rollup"].some((rule) => c.rules?.[rule] !== undefined));
          if (worked.length === 0) continue;
          // Ids are handed out in the bundle's order.
          const got = (await rowsOf(at, table.ref)).sort((a, b) => Number(a["id"]) - Number(b["id"]));
          said.forEach((row, i) => {
            for (const c of worked) {
              const want = row[c.ref] ?? null;
              const have = got[i]?.[c.ref] ?? null;
              if (linked(want) !== null) continue;
              const same = typeof want === "number" ? have !== null && Math.abs(Number(have) - want) < 0.005 : (want ?? "") === (have ?? "");
              if (!same) wrong.push(`${table.ref}[${row["@label"] ?? String(i)}].${c.ref}: sample ${String(want)}, Adminium ${String(have)}`);
            }
          });
        }
        expect(wrong.slice(0, 40), `${String(wrong.length)} differ`).toEqual([]);
      }, 300_000);

      it("lets no stranger read a staff table", async () => {
        const stranger = new Caller(at.server.base);
        for (const ref of ["people", "bookings", "guardian_links", "orders", "payments", "pay_rules", "notes"]) expect((await stranger.get(`${data(at, ref)}?limit=1`)).status, ref).toBe(401);
      }, 60_000);

      it("takes a withdrawal from somebody who is not signed in, as typed, and sends its receipt at once", async () => {
        ok(await at.owner.put("/api/v1/public-api", { enabled: true }));
        const doc = ok(await new Caller(at.server.base).get<{ publishableKey: string }>(`/apps/${KEY}/customer/surface-config.json`));
        const asPage = { baseUrl: at.server.base, publishableKey: doc.publishableKey, fetch: ((url: string, init: RequestInit = {}) => { const headers = new Headers(init.headers); headers.set("origin", at.server.base); return fetch(url, { ...init, headers }); }) as typeof fetch };
        const client = createPublicClient(asPage)!;
        const port = liveSource(client, rawCalls({ ...asPage, client }), { zone: "Europe/Berlin", offsetMs: 0, currency: "EUR" });
        const notice = { name: "Nora Kühn", contract: "Ten Classes", email: `nora.${engine}@fitness-members.dev` };
        const key = crypto.randomUUID();
        const receipt = await port.withdrawNotice(notice, "de-DE", key);
        expect(receipt).toMatchObject({ ...notice, number: expect.stringMatching(/^WD-\d{4}$/) as unknown });
        expect(Math.abs(Date.parse(receipt.receivedAt) - Date.now())).toBeLessThan(120_000);
        // The same press again is the same declaration.
        expect((await port.withdrawNotice(notice, "de-DE", key)).number).toBe(receipt.number);
        const kept = (await rowsOf(at, "withdrawal_notices")).filter((r) => r["email"] === notice.email);
        expect(kept).toHaveLength(1);
        expect(kept[0]).toMatchObject({ order_ref: "Ten Classes", scope: "all", language: "de-DE", order_id: null });
        const mail = await until(async () => (await rowsOf(at, "outbox")).find((m) => m["notice_id"] === kept[0]!["id"]), "the receipt", 30_000, 500);
        expect(mail).toMatchObject({ kind: "withdrawal_notice", to_address: notice.email });
        // Adminium looks at every class of the sample once it is added, one after the other, and the mail waits its turn behind them.
        const letter = await until(async () => ((await (await fetch(`${at.server.sink}/messages`)).json()) as Record<string, unknown>[]).map((m) => JSON.stringify(m)).find((m) => m.includes(notice.email)), "the receipt in the mailbox", 600_000, 500).catch(async (error: unknown) => {
          throw new Error(`${String(error)}\n${JSON.stringify((await rowsOf(at, "outbox")).find((m) => m["notice_id"] === kept[0]!["id"]))}`);
        });
        for (const words of [`Dein Widerruf ${receipt.number!} ist bei uns eingegangen`, "Ten Classes", "Nora Kühn", "Der ganze Vertrag"]) expect(letter).toContain(words);
        expect(letter).not.toContain("{{");
        // Too often from one address: said so, and nothing more is kept.
        await port.withdrawNotice(notice, "de-DE", crypto.randomUUID());
        await expect(port.withdrawNotice(notice, "de-DE", crypto.randomUUID())).rejects.toBeInstanceOf(TooMany);
      }, 800_000);

      describe("staff, each at their own location", () => {
        const callers: Record<string, Caller> = {};
        const users: Record<string, string> = {};
        let place: Record<string, unknown> = {};

        beforeAll(async () => {
          place = Object.fromEntries((await rowsOf(at, "locations")).map((l) => [String(l["name"]), l["id"]]));
          const roles = ok(await at.owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
          for (const [key, name] of Object.entries({ manager: "Studio manager", desk: "Front desk", instructor: "Instructor" })) {
            const email = `${key}.${engine}@fitness-staff.dev`;
            const invited = ok(await at.owner.post<{ invite: { token: string }; user: { id: string } }>("/api/v1/users", { email, name: `${name} ${engine}`, roleIds: [roles.find((r) => r.name === name)!.id] }), 201);
            const password = `${randomBytes(18).toString("base64url")}Aa1!`;
            ok(await new Caller(at.server.base, { origin: at.server.base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: password }));
            const caller = new Caller(at.server.base, { origin: at.server.base });
            await caller.signInToScreens(email, password, KEY);
            // Before a second factor the role reads nothing.
            expect((await caller.get(`${data(at, "sessions")}?limit=1`)).status, key).not.toBe(200);
            await caller.setUpSecondFactor(password);
            callers[key] = caller;
            const all = ok(await at.owner.get<{ users: { id: string; email: string }[] }>("/api/v1/users?limit=200"));
            users[key] = all.users.find((u) => u.email === email)!.id;
          }
          ok(await create(at, "location_staff", { location_id: place["Ottensen"], user_id: users["manager"], as: "manager" }), 201);
          ok(await create(at, "location_staff", { location_id: place["Winterhude"], user_id: users["desk"], as: "desk" }), 201);
          const anna = (await rowsOf(at, "instructors")).find((i) => i["name"] === "Anna Petersen")!;
          ok(await change(at, "instructors", anna["id"], { user_id: users["instructor"] }));
        }, 240_000);

        it("a manager and a front desk read their own location's classes, bookings, payments and fees", async () => {
          for (const [key, name] of [["manager", "Ottensen"], ["desk", "Winterhude"]] as const) {
            for (const ref of ["sessions", "bookings", "payments", "timetable_slots", "fees"]) {
              const where = ref === "payments" ? "counts_for" : "location_id";
              const read = async () => ({ mine: await rowsOf(at, ref, callers[key]!), theirs: (await rowsOf(at, ref)).filter((r) => String(r[where]) === String(place[name])) });
              let { mine, theirs } = await read();
              // The timetable may have made a class between the two.
              if (mine.length !== theirs.length) ({ mine, theirs } = await read());
              expect(mine.length, `${key} ${ref}`).toBe(theirs.length);
              expect(new Set(mine.map((r) => String(r[where]))), `${key} ${ref}`).toEqual(new Set([String(place[name])]));
            }
          }
        }, 180_000);

        it("neither reads a pay rule, nor what a class pays", async () => {
          for (const key of ["manager", "desk"]) {
            expect((await callers[key]!.get(`${data(at, "pay_rules")}?limit=1`)).status, key).toBe(403);
            const [one] = ok(await callers[key]!.get<{ data: Data[] }>(`${data(at, "sessions")}?limit=1`)).data;
            for (const c of ["pay", "pay_base", "pay_per_head", "payee_code"]) expect(one![c] ?? null, `${key} ${c}`).toBeNull();
          }
        }, 60_000);

        it("an instructor reads their own classes, who is in them, and their own pay rule", async () => {
          const anna = (await rowsOf(at, "instructors")).find((i) => i["name"] === "Anna Petersen")!;
          const mine = await rowsOf(at, "sessions", callers["instructor"]!);
          expect(mine.length).toBeGreaterThan(50);
          expect(new Set(mine.map((s) => String(s["instructor_id"])))).toEqual(new Set([String(anna["id"])]));
          const ids = new Set(mine.map((s) => String(s["id"])));
          for (const b of await rowsOf(at, "bookings", callers["instructor"]!)) expect(ids.has(String(b["session_id"]))).toBe(true);
          expect((await rowsOf(at, "pay_rules", callers["instructor"]!)).map((p) => p["name"])).toEqual(["Anna Petersen's"]);
          const people = await rowsOf(at, "people", callers["instructor"]!);
          expect(people.length).toBeLessThan(160);
          for (const p of people) expect([p["email"] ?? null, p["born_on"] ?? null]).toEqual([null, null]);
          expect((await callers["instructor"]!.get(`${data(at, "orders")}?limit=1`)).status).toBe(403);
        }, 180_000);

        it("the staff pages read as each role: who they are, where they work, their figures, and nothing past it", async () => {
          const portOf = async (caller: Caller): Promise<StaffPort> => {
            const doc = ok(await caller.get<Record<string, unknown>>(`/apps/${KEY}/staff/surface-config.json`));
            const config = parseStaffConfig(doc as never, { base: `/apps/${KEY}/staff/` })!;
            return liveStaff(config, async () => String(doc["csrfToken"]), caller.fetcher());
          };
          const [owner, manager, desk, instructor] = [await portOf(at.owner), await portOf(callers["manager"]!), await portOf(callers["desk"]!), await portOf(callers["instructor"]!)];
          expect([owner, manager, desk, instructor].map((p) => p.me().role)).toEqual(["owner", "manager", "desk", "instructor"]);
          expect((await placesOf(owner)).map((p) => p.name)).toEqual(["Ottensen", "Winterhude"]);
          expect(await placesOf(manager)).toEqual([{ id: String(place["Ottensen"]), name: "Ottensen" }]);
          expect((await placesOf(desk)).map((p) => p.name)).toEqual(["Winterhude"]);
          const dayOf = (moment: string) => dayIn(moment, "Europe/Berlin");
          const figures = async (port: StaffPort, where: string | null) => figuresOf(await recordsOf(port), where, dayOf);
          const mine = await figures(manager, String(place["Ottensen"]));
          expect(mine).toEqual(await figures(owner, String(place["Ottensen"])));
          expect(mine.retention.at(-1)!.active).toBe(56);
          // How full depends on the day the sample is added: a week half over counts its first classes alone.
          expect(mine.fill).toHaveLength(5);
          for (const x of mine.fill) expect(x.share).toBeGreaterThan(40);
          for (const x of mine.fill) expect(x.share).toBeLessThan(90);
          // Kept at the other location: named by the booking door, with nothing else of him.
          expect(await desk.desk.find("marco.ruiz@example.com")).toMatchObject({ name: "Marco Ruiz", home: null });
          expect(await owner.desk.priceChanges()).toEqual([]);
        }, 240_000);

        it("a manager puts a stand-in on a class of their location: somebody who teaches there and is free", async () => {
          const [kind] = (await rowsOf(at, "class_types")).filter((t) => t["name"] === "Reformer Flow");
          const next = (await rowsOf(at, "sessions")).find((s) => s["class_type_id"] === kind!["id"] && String(s["location_id"]) === String(place["Ottensen"]) && s["state"] === "planned" && String(s["starts_at"]) > iso(24 * 3))!;
          const there = new Set((await rowsOf(at, "instructor_locations")).filter((x) => String(x["location_id"]) === String(place["Ottensen"])).map((x) => String(x["instructor_id"])));
          const others = (await rowsOf(at, "instructors")).filter((i) => i["id"] !== next["instructor_id"]);
          const replies: Data[] = [];
          for (const one of others) {
            const reply = await change(at, "sessions", next["id"], { instructor_id: one["id"], usual_instructor_id: next["instructor_id"] }, callers["manager"]!);
            if (!there.has(String(one["id"]))) { expect(reply, String(one["name"])).toMatchObject({ status: 403, code: "COLUMN_FORBIDDEN" }); continue; }
            if (reply.status === 200) { replies.push(reply.body.data); break; }
            expect(reply.code).toBe("BOOKING_TAKEN");
          }
          expect(replies).toMatchObject([{ substitute: 1 }]);
          ok(await change(at, "sessions", next["id"], { instructor_id: next["instructor_id"], usual_instructor_id: null }));
        }, 120_000);

        it("a front desk marks nobody of another location, and changes no price", async () => {
          const other = (await rowsOf(at, "bookings")).find((b) => String(b["location_id"]) === String(place["Ottensen"]) && b["state"] === "booked")!;
          expect([403, 404]).toContain((await change(at, "bookings", other["id"], { excused: true }, callers["desk"]!)).status);
          const [plan] = await rowsOf(at, "membership_plans");
          expect((await change(at, "membership_plans", plan!["id"], { price: 1 }, callers["desk"]!)).status).toBe(403);
        }, 60_000);
      });

      describe("the rules a booking is held to", () => {
        let person: Data[] = [];
        let session: Data;
        // Through the desk's own door: nothing else puts anybody in a place.
        let open: Data;
        const book = (who: number, more: Data = {}, of: Data = session, list: Data[] = person) => at.owner.post<{ data: { booking: Data } }>(`${data(at, "bookings")}/book`, { session: String(of["id"]), person: String(list[who]!["id"]), key: crypto.randomUUID(), ...more });
        const giveUp = (who: number, of: Data = session) => at.owner.post<{ data: { booking: Data; late: boolean } }>(`${data(at, "bookings")}/book/cancel`, { session: String(of["id"]), person: String(person[who]!["id"]) });
        const makeClass = async (hours: number, more: Data = {}) => {
          const room = (await rowsOf(at, "rooms")).find((r) => r["name"] === (more["room"] ?? "Studio Elbe"))!;
          const type = more["priced"] === true ? (await rowsOf(at, "class_types")).find((t) => t["name"] === "Vinyasa Yoga")! : open;
          const { room: _room, priced: _priced, ...rest } = more;
          return create(at, "sessions", { class_type_id: type["id"], room_id: room["id"], starts_at: iso(hours), ends_at: iso(hours + 1), places: 2, online_places: 2, cancel_until: iso(hours - 12), fee_applies: 1, fee_amount: 10, ...rest });
        };

        /** A class soon, at the first hour the sample leaves the room free. */
        const firstFree = async (hours: number[]): Promise<Data> => {
          for (const h of hours) {
            const reply = await makeClass(h, { places: 10 });
            if (reply.status === 201) return reply.body.data;
          }
          throw new Error("the room is taken all day");
        };

        beforeAll(async () => {
          person = (await rowsOf(at, "people")).filter((p) => p["email"] !== null).slice(0, 6);
          open = ok(await create(at, "class_types", { name: "Open Day", minutes: 60, free: true }), 201).data;
          session = ok(await makeClass(24 * 90), 201).data;
        }, 120_000);

        it("a class takes its kind's name, its room's location and its kind's price", async () => {
          const priced = ok(await makeClass(24 * 96, { priced: true }), 201).data;
          expect(priced).toMatchObject({ title: "Vinyasa Yoga", kind: "class", state: "planned" });
          expect(Number(priced["drop_in_price"])).toBe(26);
          expect(priced["location_id"]).not.toBeNull();
          expect(priced["settles_at"]).not.toBeNull();
        });

        it("nobody types a booking, the owner included", async () => {
          expect(await create(at, "bookings", { session_id: session["id"], person_id: person[0]!["id"], way: "free" })).toMatchObject({ status: 403, code: "BOOK_DOOR_ONLY" });
        }, 60_000);

        it("takes as many people as it has places, each once; a place given up is taken by the next, and booking again is a new row", async () => {
          const first = ok(await book(0)).data.booking;
          expect((await book(0)).status).toBe(409);
          ok(await book(1));
          expect(await book(2)).toMatchObject({ status: 409, code: "BOOK_REFUSED" });
          const back = ok(await giveUp(0)).data;
          expect([back.late, back.booking["state"], Number(back.booking["holds_place"] ?? 0), Number(back.booking["gives_back"]), Number(back.booking["marks"])]).toEqual([false, "cancelled", 0, 1, 0]);
          ok(await book(2));
          expect((await book(0)).status).toBe(409);
          ok(await giveUp(2));
          expect(ok(await book(0)).data.booking["id"]).not.toBe(first["id"]);
          const now = (await rowsOf(at, "sessions")).find((s) => s["id"] === session["id"])!;
          expect(Number(now["booked"])).toBe(2);
        }, 120_000);

        it("gives the last place to one of twenty who ask at once", async () => {
          const one = ok(await makeClass(24 * 91, { places: 1 }), 201).data;
          const many = (await rowsOf(at, "people")).slice(20, 40);
          const replies = await Promise.all(many.map((_, i) => book(i, {}, one, many)));
          expect(replies.filter((r) => r.status === 200).length, replies.map((r) => r.status).join(" ")).toBe(1);
        }, 180_000);

        it("never gives one spot to two people, and frees it with the booking", async () => {
          const reformer = ok(await makeClass(24 * 92, { room: "Reformer Room", places: 10 }), 201).data;
          const spot = (await rowsOf(at, "spots")).find((s) => s["name"] === "R7")!;
          const first = ok(await book(0, { spot: String(spot["id"]) }, reformer)).data.booking;
          expect(Number(first["spot_taken"])).toBe(7);
          expect((await book(1, { spot: String(spot["id"]) }, reformer)).status).toBe(409);
          expect(ok(await giveUp(0, reformer)).data.booking["spot_taken"] ?? null).toBeNull();
          ok(await book(1, { spot: String(spot["id"]) }, reformer));
        }, 120_000);

        it("past the cut-off a cancel is late, and a free class leaves neither a mark nor a fee", async () => {
          const soon = await firstFree([3, 4, 5, 6, 7, 8, 9, 10]);
          const b = ok(await book(0, {}, soon)).data.booking;
          expect((await change(at, "bookings", b["id"], { state: "cancelled" })).status).not.toBe(200);
          const late = ok(await giveUp(0, soon)).data;
          expect([late.late, late.booking["state"], Number(late.booking["marks"]), Number(late.booking["charges_fee"])]).toEqual([true, "late_cancelled", 0, 0]);
        }, 180_000);

        it("lets somebody in once", async () => {
          const soon = await firstFree([5, 6, 7, 8, 9, 10]);
          const b = ok(await book(0, {}, soon)).data.booking;
          expect(ok(await change(at, "bookings", b["id"], { state: "attended", came_by: "desk" })).data["came_at"]).not.toBeNull();
          expect((await change(at, "bookings", b["id"], { state: "attended" })).status).toBe(409);
        }, 60_000);

        it("gives an instructor one class at a time, and works out what it pays", async () => {
          const ole = (await rowsOf(at, "instructors")).find((i) => i["name"] === "Ole Jensen")!;
          const paid = ok(await makeClass(24 * 93, { instructor_id: ole["id"], places: 10, heads_counted: 9 }), 201).data;
          expect(Number(paid["pay"])).toBe(34);
          expect([409, 422]).toContain((await makeClass(24 * 93 + 0.5, { instructor_id: ole["id"], places: 10 })).status);
          const sophie = (await rowsOf(at, "instructors")).find((i) => i["name"] === "Sophie Martin")!;
          const step = ok(await makeClass(24 * 94, { instructor_id: sophie["id"], places: 20, heads_counted: 12 }), 201).data;
          expect(Number(step["pay"])).toBe(38);
          const felix = (await rowsOf(at, "instructors")).find((i) => i["name"] === "Felix Brenner")!;
          const none = ok(await makeClass(24 * 95, { instructor_id: felix["id"] }), 201).data;
          expect([Number(none["pay_missing"]), none["pay"] ?? null]).toEqual([1, null]);
          // A rule given later: the class still says it is missing, never that it pays nothing, until its instructor is set again.
          ok(await change(at, "instructors", felix["id"], { pay_rule_id: ole["pay_rule_id"] }));
          const now = (await rowsOf(at, "sessions")).find((s) => s["id"] === none["id"])!;
          expect([Number(now["pay_missing"]), now["pay"] ?? null]).toEqual([1, null]);
          ok(await change(at, "sessions", none["id"], { instructor_id: null }));
          expect(ok(await change(at, "sessions", none["id"], { instructor_id: felix["id"] })).data).toMatchObject({ pay_missing: 0 });
          expect(Number((await rowsOf(at, "sessions")).find((s) => s["id"] === none["id"])!["pay"])).toBe(28);
        }, 180_000);
      });

      it("hands the member side the studio's own skin, never one that breaks the contract", async () => {
        const wear = async (skin: ReturnType<typeof skinBundle>) => {
          const kept = await at.owner.post(`/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(skin.integrity)}`, skin.buffer);
          expect([200, 201], JSON.stringify(kept.body).slice(0, 600)).toContain(kept.status);
          ok(await at.owner.post("/api/v1/add-ons", { key: skin.key, version: skin.version, attachTo: [KEY], connectionId: at.connectionId }));
          return ok(await new Caller(at.server.base).get<{ skin?: { key: string; base: string } }>(`/apps/${KEY}/customer/surface-config.json`)).skin;
        };
        const worn = await wear(skinBundle());
        expect(worn?.key).toBe("local-harbour-skin");
        // One with a link that runs a script: the studio is told where it breaks, and its pages keep the look they have.
        const after = await wear(skinBundle({ key: "local-broken-skin", edit: (s) => s.slots["footer"]!.c.push({ t: "link", to: "javascript:alert(1)", text: "{emailText}" }) }));
        expect(after?.key).toBe("local-harbour-skin");
        const { shops } = ok(await at.owner.get<{ shops: { wears: boolean; problems: { path: string; message: string }[] }[] }>("/api/v1/add-ons/local-broken-skin/skin"));
        expect(shops[0]?.wears).toBe(false);
        expect(JSON.stringify(shops[0]?.problems)).toContain("javascript:alert(1)");
        const css = await fetch(`${at.server.base}${worn!.base}css/header.css`);
        expect([css.status, css.headers.get("x-content-type-options")]).toEqual([200, "nosniff"]);
        expect((await fetch(`${at.server.base}${worn!.base}manifest.json`)).status).toBe(404);
      }, 180_000);

      /** The words of a page somebody opens now, as the page reads them: the config its server gives the side, then the words. */
      const pageOf = async (side: "customer" | "staff", language: Language): Promise<(key: string) => string> => {
        const caller = side === "staff" ? at.owner : new Caller(at.server.base);
        const doc = ok(await caller.get<Data>(`/apps/${KEY}/${side}/surface-config.json`));
        vi.resetModules();
        const plain = fetch;
        vi.stubGlobal("fetch", (path: string, init: RequestInit) => plain(`${at.server.base}${path}`, { ...init, headers: caller.sessionHeaders() }));
        try {
          const [served, { loadWords }, { translator }] = await Promise.all([import("../i18n/served.ts"), import("../i18n/load.ts"), import("../i18n/index.tsx")]);
          served.setServedWords(doc, side);
          await loadWords(language);
          return translator(language) as (key: string) => string;
        } finally {
          vi.unstubAllGlobals();
        }
      };
      /** What the owner below made of three words, and what each side's page shows of them. */
      const showsTheirs = async () => {
        const [member, staff, english] = [await pageOf("customer", "de-DE"), await pageOf("staff", "de-DE"), await pageOf("customer", "en-US")];
        expect([member("legal.band"), staff("points.title"), member("rules.read"), staff("rules.read")]).toEqual(["Kleingedrucktes", "Bitte prüfen lassen", "Ich halte mich an Fassung {n}.", "Ich halte mich an Fassung {n}."]);
        expect([member("rules.care"), staff("points.does"), english("rules.read")]).toEqual([MESSAGES["de-DE"]!["rules.care"], MESSAGES["de-DE"]!["points.does"], MESSAGES["en-US"]!["rules.read"]]);
      };

      it("shows the words the owner changed in Translations, on the side each belongs to", async () => {
        const words = `/api/v1/i18n/packages/${encodeURIComponent(`app:${KEY}`)}/words`;
        const write = (part: string, key: string, value: string) => at.owner.put(words, { locale: "de-DE", part, key, value });
        expect((await pageOf("customer", "de-DE"))("rules.read")).toBe(MESSAGES["de-DE"]!["rules.read"]);
        ok(await write("customer", "legal.band", "Kleingedrucktes"));
        ok(await write("staff", "points.title", "Bitte prüfen lassen"));
        ok(await write("shared", "rules.read", "Ich halte mich an Fassung {n}."));
        await showsTheirs();
        // The words of the law's buttons are nobody's to change.
        expect(await write("customer", "leave.do", "Weg damit")).toMatchObject({ status: 422, code: "ERR_I18N_LOCKED" });
      }, 60_000);

      it("updates to the next version with nothing changed: every row as it was", async () => {
        const now = await counts();
        const next = appBundle({ version: NEXT });
        await upload(next);
        const updated = await at.owner.post<{ from: string; to: string }>(`/api/v1/apps/${KEY}/update`, {});
        expect(updated.status, JSON.stringify(updated.body).slice(0, 800)).toBe(200);
        expect([updated.body.from, updated.body.to]).toEqual([VERSION, NEXT]);
        expect(await counts()).toEqual(now);
        // The owner's words are theirs over an update too.
        await showsTheirs();
      }, 300_000);

      it("removes the sample: only what was made since is left", async () => {
        ok(await at.owner.post(`/api/v1/apps/${KEY}/sample-data/remove-plan`));
        ok(await at.owner.post(`/api/v1/apps/${KEY}/sample-data/remove`, { keepChanged: false }));
        await until(async () => (ok(await at.owner.get<{ loaded: boolean }>(`/api/v1/apps/${KEY}/sample-data`)).loaded ? undefined : true), "the sample to be removed", 600_000, 2_000);
        const after = await counts();
        for (const ref of ["people", "orders", "memberships", "payments"]) expect(after[ref]!, ref).toBeLessThanOrEqual(before[ref]! / 4);
      }, 700_000);

      it("a studio with no settings yet opens its settings, and its name is saved", async () => {
        for (const row of await rowsOf(at, "settings")) ok(await at.owner.send("DELETE", `${data(at, "settings")}/${String(row["id"])}`));
        const doc = ok(await at.owner.get<Record<string, unknown>>(`/apps/${KEY}/staff/surface-config.json`));
        const port = liveStaff(parseStaffConfig(doc as never, { base: `/apps/${KEY}/staff/` })!, async () => String(doc["csrfToken"]), at.owner.fetcher());
        const house = await settingsThere(port);
        await saveSettings(port, house, { studio_name: "New Studio" });
        const [row, ...more] = await rowsOf(at, "settings");
        expect([row!["studio_name"], Number(row!["settle_hours"]), more.length]).toEqual(["New Studio", BEFORE_SETTINGS["settle_hours"], 0]);
      }, 120_000);
    });
  });
});
