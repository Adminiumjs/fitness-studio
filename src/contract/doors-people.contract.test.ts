/** THE OTHER DOORS: families, a later start, a pause, the pass, the desk, the weekly timetable, health answers and a serious reason. */
import { describe, expect, it, vi } from "vitest";

import type { StillPaying } from "../data/paying.ts";
import { type Session } from "../data/port.ts";
import { dayIn } from "../i18n/format.ts";
import { KEY } from "../manifest/build.ts";
import { signInTablet } from "../screens/staff/settings/SignIns.tsx";
import { ENGINES, serverVersion, ok, until } from "../testing/contract-harness.ts";
import { mailsTo, memberPage, payOnDemo, signedIn } from "../testing/member.ts";
import { ADMIN, DAY, HOUR, PORT_BASE, studioOn, why, ZONE, type Member, type Row } from "../testing/studio.ts";

describe.skipIf(why !== null)(`people${why === null ? ` (${serverVersion()})` : `, skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) =>
    describe.skipIf(!available)(`on ${engine}`, () => {
      const { server, owner, at, staff, now, later, iso, offset, url, rows, row, make, set, klass, enter, member, joined, buys, books, mine, said, refusedWith, portOf } = studioOn(engine, "people", PORT_BASE + 10);

      it("a picture staff put on a class, an instructor and the studio is what a visitor's page shows", async () => {
        const [connection, png] = [/data\/([^/]+)\//.exec(url("settings"))![1]!, Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")];
        for (const [ref, id, column] of [["class_types", at.yoga["id"], "picture"], ["instructors", at.anna["id"], "photo"], ["settings", at.settings["id"], "logo"]] as const) {
          const table = decodeURIComponent(url(ref).split("/").at(-1)!);
          const file = ok(await owner.post<{ ref: string }>(`/api/v1/files?${new URLSearchParams({ filename: `${column}.png`, connectionId: connection, table, column }).toString()}`, png), 201);
          await set(ref, id, { [column]: file.ref });
        }
        const { port } = await memberPage(server, undefined, offset());
        const [house, studio] = [await port.house(), await port.studio()];
        const shown = [house.types.find((x) => x.id === String(at.yoga["id"]))!.picture, house.instructors.find((x) => x.id === String(at.anna["id"]))!.photo, studio.logo];
        for (const address of shown) {
          // As an <img> asks for it: no key and no session.
          const res = await fetch(address!);
          expect([res.status, res.headers.get("content-type")], String(address)).toEqual([200, expect.stringMatching(/^image\//)]);
        }
        expect(house.types.find((x) => x.id === String(at.openDay["id"]))!.picture).toBeNull();
      }, 120_000);

      it("a spot out of order that day is no free place on a visitor's page, and is one again once it is mended", async () => {
        const s = await klass({ room_id: at.bikes["id"], places: 3 });
        const day = dayIn(String(s["starts_at"]), ZONE);
        const { port } = await memberPage(server, undefined, offset());
        const shows = async (n: number) => until(async () => ((await port.sessions(day, day)).find((x: Session) => x.id === String(s["id"]))?.free === n ? true : undefined), `${String(n)} free places`, 120_000, 1_000);
        await shows(3);
        const broken = (await rows("spots")).find((x) => x["name"] === "B3")!;
        const block = await make("spot_blocks", { spot_id: broken["id"], from_on: day, until_on: day });
        await shows(2);
        await set("spot_blocks", block["id"], { from_on: "2027-06-01", until_on: "2027-06-01" });
        await shows(3);
      }, 400_000);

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
        const letter = await until(async () => (await mailsTo(server, String(uma.row["email"]))).find((m) => m.text.includes(`join/l-${String(order["id"])}`)), "the mail with its link", 120_000, 1_000);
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

      it("the owner reads who signs in, by name, and gives a tablet and an instructor theirs; nobody else reads it", async () => {
        const boss = await portOf(owner);
        const list = (await boss.desk.signIns())!;
        expect(list.find((x) => x.id === staff.desk.id)).toMatchObject({ roles: ["desk"], ready: true, sample: false });
        expect(list.find((x) => x.id === staff.kiosk.id)).toMatchObject({ roles: ["kiosk"], ready: true });
        for (const who of ["manager", "desk", "anna", "kiosk"] as const) {
          expect(await staff[who].port.desk.signIns(), who).toBeNull();
          expect((await staff[who].caller.get("/api/v1/users?limit=100")).status, who).toBe(403);
        }
        // Invited and never signed in: named, and not ready; Adminium refuses them where the page would not offer them.
        const roles = ok(await owner.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        const { user } = ok(await owner.post<{ user: { id: string } }>("/api/v1/users", { email: `late.${engine}@fitness-staff.dev`, name: "Lars Later", roleIds: [roles.find((r) => r.name === "Front desk")!.id] }), 201);
        expect((await boss.desk.signIns())!.find((x) => x.id === user.id)).toMatchObject({ name: "Lars Later", ready: false });
        await expect(boss.create("location_staff", { location_id: at.ottensen["id"], user_id: user.id, as: "desk" })).rejects.toThrow();
        const door = await boss.create("devices", { name: "Side door", location_id: String(at.winterhude["id"]) });
        await signInTablet(boss, String(door["id"]), String(at.winterhude["id"]), staff.kiosk.id);
        expect(String((await row("devices", door["id"]))["user_id"])).toBe(staff.kiosk.id);
        const listed = (await rows("location_staff")).filter((x) => String(x["user_id"]) === staff.kiosk.id && String(x["location_id"]) === String(at.winterhude["id"]));
        expect(listed).toMatchObject([{ as: "kiosk" }]);
        await boss.remove("location_staff", String(listed[0]!["id"]));
        await boss.remove("devices", String(door["id"]));
        await boss.update("instructors", String(at.greta["id"]), { user_id: staff.felix.id }).then(() => { throw new Error("one sign-in for two instructors"); }, () => undefined);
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
        // The owner too, as members are told, from the class and from the person's own page.
        const boss = await portOf(owner);
        expect(await boss.desk.shares(null)).toEqual([id]);
        expect((await boss.desk.health(id, null)).lines).toEqual([{ question: "What should your instructor know?", answer: SAID }]);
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

      it("nobody who still pays for a membership deletes their account: nothing is sent; whoever pays for none does", async () => {
        const deletes = (m: Member) => vi.spyOn(m.client, "forgetMe");
        const kept = async (m: Member) => { expect(await row("people", m.row["id"])).toMatchObject({ name: m.row["name"], email: m.row["email"] }); expect((await m.port.me())?.id).toBe(String(m.row["id"])); };
        const own = await member("Olaf Zahlt", {}, true);
        const held = await joined(own);
        const sent = deletes(own);
        await expect(own.port.erase()).rejects.toMatchObject({ paying: { reason: "running", until: null } });
        // Cancelled, and bound for a year: the service charges until then.
        await own.client.memberships.cancel(held.id);
        const [left] = (await own.client.memberships.mine()).memberships;
        expect(left).toMatchObject({ status: "cancelling" });
        const refused = await own.port.erase().then(() => null, (error: unknown) => error as StillPaying);
        expect(refused).toMatchObject({ paying: { reason: "ends-later" } });
        expect(refused!.paying.until! > dayIn(left!.paidThrough!, ZONE)).toBe(true);
        expect(sent).not.toHaveBeenCalled();
        await kept(own);
        // A child's, paid by the guardian.
        const gerd = await member("Gerd Zahlt", {}, true);
        await gerd.port.addChild("Gesa Zahlt", "2019-05-02");
        await joined(gerd, at.dance, true, (await gerd.port.me())!.children[0]!.id);
        const his = deletes(gerd);
        await expect(gerd.port.erase()).rejects.toMatchObject({ paying: { reason: "running" } });
        expect(his).not.toHaveBeenCalled();
        await kept(gerd);
        // Nothing running: deleted, and signed out.
        const nils = await member("Nils Geht", {}, true);
        expect(await nils.port.erase()).toEqual({ kept: 0 });
        expect((await row("people", nils.row["id"]))["email"]).toBeNull();
        expect(await nils.port.me()).toBeNull();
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
