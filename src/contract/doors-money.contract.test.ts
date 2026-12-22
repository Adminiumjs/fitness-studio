/** WHAT COMES BACK, AND TO WHOM: each way somebody could have kept a class and its money, told one sum and paid another, or booked past an age. */
import { describe, expect, it } from "vitest";

import type { Booking } from "../data/port.ts";
import { dayIn } from "../i18n/format.ts";
import { addDays } from "../i18n/format.ts";
import { ENGINES, ok, serverVersion, until } from "../testing/contract-harness.ts";
import { payOnDemo } from "../testing/member.ts";
import { DAY, HOUR, PORT_BASE, studioOn, why, ZONE, type Member, type Row } from "../testing/studio.ts";

describe.skipIf(why !== null)(`what comes back${why === null ? ` (${serverVersion()})` : `, skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) =>
    describe.skipIf(!available)(`on ${engine}`, () => {
      const { server, owner, at, staff, now, later, iso, url, rows, row, make, set, klass, enter, member, joined, buys, books, mine, refusedWith } = studioOn(engine, "money", PORT_BASE + 20);
      const move = (ref: string, id: unknown, values: Row, who = owner) => who.patch<{ data: Row }>(`${url(ref)}/${String(id)}`, { values });
      const one = async (m: Member, s: Row): Promise<Booking> => (await mine(m, s))[0]!;
      const gone = async (m: Member, s: Row) => { const b = await one(m, s); const cost = await m.port.mayCancel(b); await m.port.cancel(b, cost, false); return { b, cost }; };

      it("one booking of a class that takes place is never called off for somebody who came, missed it or cancelled late; calling the class off is", async () => {
        const [cato, mio, lia] = [await member("Cato Kam", {}, true), await member("Mio Fehlt", {}, true), await member("Lia Spaet", {}, true)];
        for (const m of [cato, mio, lia]) await buys(m);
        const s = await klass({ at: now() + 3 * HOUR });
        for (const m of [cato, mio, lia]) await books(m, s);
        await gone(lia, s);
        const [came, missed, late] = [await one(cato, s), await one(mio, s), await one(lia, s)];
        await staff.desk.port.update("bookings", came.id, { state: "attended" });
        for (const b of [came, late]) for (const who of [staff.desk.caller, staff.manager.caller, owner]) expect((await move("bookings", b.id, { state: "class_cancelled" }, who)).status).not.toBe(200);
        // The studio calls the whole class off before it began: everybody has everything back, whatever became of them.
        await staff.manager.port.update("sessions", String(s["id"]), { state: "cancelled", change_note: "No heating." });
        await until(async () => ((await Promise.all([came, missed, late].map((b) => row("bookings", b.id)))).every((b) => b["state"] === "class_cancelled") ? true : undefined), "the three closed", 120_000, 1_000);
        for (const m of [cato, mio, lia]) await until(async () => ((await m.port.wallet()).packs[0]!.left === 5 ? true : undefined), "the class back on the pack", 30_000, 500);
      }, 400_000);

      it("a booking whose payment is on its way is not called off until that has landed, or its money would stay", async () => {
        const mara = await member("Mara Bald", {}, true);
        const s = await klass();
        const answer = await mara.port.mayBook(String(s["id"]), null);
        const done = await mara.port.book({ sessionId: String(s["id"]), forId: null, with: { dropIn: answer.buy.dropIn!.id }, spotId: null, price: 34, key: crypto.randomUUID() });
        await payOnDemo(server, owner, (done as { url: string }).url, "settles-late");
        // The place is hers meanwhile: the desk took the price too.
        const { id } = await one(mara, s);
        await make("payments", { booking_id: id, amount: 34, method: "bank", paid_at: iso(now()) });
        await set("bookings", id, { state: "booked" });
        const off = await move("bookings", id, { state: "class_cancelled" });
        expect([off.status, off.code]).toEqual([409, "PAYMENT_IN_FLIGHT"]);
        expect((await row("bookings", id))["state"]).toBe("booked");
      }, 300_000);

      it("the flat fee charged is the one told when they booked: a rise doesn't reach them, a cut does", async () => {
        const [ria, sam, una] = [await member("Ria Zehn", {}, true), await member("Sam Zehn", {}, true), await member("Una Keine", {}, true)];
        for (const m of [ria, sam, una]) await joined(m);
        const [raised, cut, begun] = [await klass({ at: now() + 4 * HOUR }), await klass({ at: now() + 6 * HOUR }), await klass({ at: now() + 8 * HOUR })];
        /** The studio changes it, and its classes follow. */
        const feeIs = async (amount: number, on = true) => {
          await set("settings", at.settings["id"], { fee_on: on, fee_amount: amount });
          const want = on ? `1/${String(amount)}` : "0";
          await until(async () => ((await rows("sessions")).filter((x) => [raised, cut, begun].some((c) => c["id"] === x["id"])).every((x) => (Number(x["fee_applies"]) === 1 ? `1/${String(Number(x["fee_amount"]))}` : "0") === want) ? true : undefined), `the classes' fee: ${want}`, 150_000, 2_000);
        };
        const feeOf = async (b: Booking) => until(async () => (await rows("fees")).find((f) => String(f["booking_id"]) === b.id), "the fee", 60_000, 500);
        await feeIs(10);
        expect((await ria.port.mayBook(String(raised["id"]), null)).holdings[0]!.late).toEqual({ kind: "fee", amount: 10 });
        await books(ria, raised);
        await books(sam, cut);
        await feeIs(10, false);
        await books(una, begun);
        await feeIs(12);
        const [up, none] = [await gone(ria, raised), await gone(una, begun)];
        await feeIs(6);
        const down = await gone(sam, cut);
        await feeIs(10);
        expect([up.cost.fee, down.cost.fee, none.cost.fee]).toEqual([10, 6, null]);
        expect([Number((await feeOf(up.b))["amount"]), Number((await feeOf(down.b))["amount"])]).toEqual([10, 6]);
        expect((await rows("fees")).some((f) => String(f["booking_id"]) === none.b.id)).toBe(false);
      }, 900_000);

      it("a late cancel taken back and made again is asked for once; what staff waived stays waived, and what waived itself comes back", async () => {
        const [mia, ed, zoe] = [await member("Mia Wieder", {}, true), await member("Ed Ausnahme", {}, true), await member("Zoe Erlassen", {}, true)];
        for (const m of [mia, ed, zoe]) await joined(m);
        const s = await klass({ at: now() + 10 * HOUR });
        const feeOf = async (m: Member) => (await rows("fees")).filter((f) => String(f["payer_id"]) === String(m.row["id"]));
        const stands = async (m: Member) => { const all = await feeOf(m); expect(all).toHaveLength(1); return [all[0]!["state"], Number(all[0]!["still_charged"])]; };
        for (const m of [mia, ed, zoe]) { await books(m, s); await gone(m, s); await until(async () => ((await feeOf(m)).length === 1 ? true : undefined), "the fee", 60_000, 500); }
        await staff.desk.port.update("fees", String((await feeOf(zoe))[0]!["id"]), { state: "waived" });
        // Mia and Zoe take theirs back. Ed's is excused: once the rule has let his go, it has looked at everybody's.
        for (const m of [mia, zoe]) { const a = await m.port.mayBook(String(s["id"]), null); await m.port.book({ sessionId: String(s["id"]), forId: null, with: { holding: a.holdings[0]!.key }, spotId: null, price: null, key: crypto.randomUUID() }); }
        const edBooking = String((await feeOf(ed))[0]!["booking_id"]);
        await staff.desk.port.update("bookings", edBooking, { excused: true });
        const ruled = async (done: () => Promise<boolean>, what: string) => { for (let n = 0; n < 8; n += 1) { await later(now() + 5 * 60_000 + 5_000); if (await until(async () => ((await done()) ? true : undefined), what, 20_000, 1_000).catch(() => false)) return; } throw new Error(`${what}: ${JSON.stringify([await feeOf(mia), await feeOf(ed), await feeOf(zoe)])}`); };
        await ruled(async () => (await feeOf(ed))[0]!["state"] === "waived", "the excused fee let go");
        expect(await stands(mia)).toEqual(["waiting", 0]);
        for (const m of [mia, zoe]) await gone(m, s);
        expect(await stands(mia)).toEqual(["waiting", 1]);
        // The excuse was a mistake: his booking charges again, so his fee counts again. The one staff waived does not.
        await staff.desk.port.update("bookings", edBooking, { excused: false });
        await ruled(async () => (await feeOf(ed))[0]!["state"] === "waiting", "the fee that waived itself is back");
        expect(await stands(zoe)).toEqual(["waived", 1]);
        for (const who of [staff.desk.caller, staff.manager.caller]) expect((await move("fees", (await feeOf(zoe))[0]!["id"], { state: "waiting" }, who)).status).not.toBe(200);
        await later(Date.parse(String((await feeOf(mia))[0]!["waive_until"])) + 60_000);
        await until(async () => ((await Promise.all([mia, ed].map(stands))).every(([state]) => state === "unpaid") ? true : undefined), "both asked for", 120_000, 1_000);
        expect(await stands(zoe)).toEqual(["waived", 1]);
        expect(Number((await feeOf(mia))[0]!["due"])).toBe(10);
        await until(async () => ((await rows("outbox")).filter((o) => o["kind"] === "fee" && [mia, ed].some((m) => String(o["person_id"]) === String(m.row["id"]))).length === 2 ? true : undefined), "one mail each", 60_000, 1_000);
      }, 900_000);

      it("an order whose payment came back is over: its pack is void, and it is never marked as paid again", async () => {
        const lou = await member("Lou Zurueck", {}, true);
        await buys(lou);
        const order = (await rows("orders")).find((o) => String(o["person_id"]) === String(lou.row["id"]))!;
        await set("orders", order["id"], { state: "returned" });
        await until(async () => ((await rows("offers_vouchers")).find((v) => v["holder_email"] === lou.row["email"])?.["status"] === "voided" ? true : undefined), "the pack void", 30_000, 500);
        for (const who of [owner, staff.manager.caller, staff.desk.caller]) expect((await move("orders", order["id"], { state: "paid" }, who)).status).not.toBe(200);
        expect((await row("orders", order["id"]))["state"]).toBe("returned");
        // A new one is sold.
        await buys(lou);
        await until(async () => ((await lou.port.wallet()).packs.some((p) => p.left === 5) ? true : undefined), "the new pack", 30_000, 500);
      }, 300_000);

      it("moved up from the list, and the class moved to a later day: free until the later of the two moments", async () => {
        const [ana, cem] = [await member("Ana Geht", {}, true), await member("Cem Rueckt", {}, true)];
        for (const m of [ana, cem]) await buys(m);
        const starts = now() + 30 * HOUR;
        const s = await klass({ at: starts, places: 1 });
        await books(ana, s);
        await cem.port.joinList(String(s["id"]), null, "k");
        await gone(ana, s);
        const up = await until(async () => (await mine(cem, s)).find((b) => b.state === "booked"), "moved up", 150_000, 3_000);
        expect(up.promoted).toBe(true);
        const told = String((await row("bookings", up.id))["promoted_free_until"]);
        await staff.manager.port.update("sessions", String(s["id"]), { starts_at: iso(starts + 3 * DAY), ends_at: iso(starts + 3 * DAY + HOUR) });
        await until(async () => (Date.parse(String((await row("bookings", up.id))["cancel_until"])) > Date.parse(told) + DAY ? true : undefined), "the class's own free time on the booking", 90_000, 1_000);
        // Past the moment they were given, and long before the class's own.
        await later(Date.parse(told) + HOUR);
        const back = await enter(cem.row, true);
        const b = await one(back, s);
        expect(Date.parse(b.cancelUntil!)).toBeGreaterThan(now());
        expect(await back.port.mayCancel(b)).toMatchObject({ outcome: "free" });
        await gone(back, s);
        expect((await row("bookings", up.id))["state"]).toBe("cancelled");
        await until(async () => ((await back.port.wallet()).packs[0]!.left === 5 ? true : undefined), "the class back on the pack", 30_000, 500);
      }, 500_000);

      it("a pack without the tick is good from the fifteenth day after its payment, whenever it was ordered", async () => {
        const uwe = await member("Uwe Spaeter", {}, true);
        // As the desk prepares one, by this day's clock: a page's own week could end before the money is here.
        const order = await make("orders", { person_id: uwe.row["id"], channel: "link", proved: true, pay_until: iso(now() + 7 * DAY) });
        await make("order_lines", { order_id: order["id"], kind: "pack", pack_product_id: at.five["id"] });
        expect((await row("orders", order["id"]))["usable_from"] ?? null).toBeNull();
        await later(now() + 5 * DAY);
        await make("payments", { order_id: order["id"], amount: 120, method: "bank", paid_at: iso(now()) });
        await set("orders", order["id"], { state: "paid" });
        const paid = await row("orders", order["id"]);
        const first = addDays(dayIn(iso(now()), ZONE), 15);
        expect(String(paid["usable_from"]).slice(0, 10)).toBe(first);
        // Nothing can be used while all of the money can still go back.
        expect(Date.parse(`${first}T00:00:00+01:00`)).toBeGreaterThan(Date.parse(String(paid["paid_at"])) + 14 * DAY);
        const pack = await until(async () => (await rows("offers_vouchers")).find((v) => v["holder_email"] === uwe.row["email"]), "the pack", 60_000, 500);
        expect(String(pack["usable_from"]).slice(0, 10)).toBe(first);
      }, 300_000);

      it("a pack withdrawn from takes what is booked ahead with it, once, and no late cancel of it comes back", async () => {
        const wim = await member("Wim Zurueck", {}, true);
        // As the desk prepares one, by this day's clock: a page's own week would be over by now.
        const order = await make("orders", { person_id: wim.row["id"], channel: "link", proved: true, pay_until: iso(now() + 7 * DAY) });
        await make("order_lines", { order_id: order["id"], kind: "pack", pack_product_id: at.five["id"] });
        // Ticked "at once" by its buyer, and paid outside.
        await refusedWith(wim.port.join({ what: { link: String(order["id"]) }, forId: null }, { service: null, early: true, signature: null, health: null }));
        await make("payments", { order_id: order["id"], amount: 120, method: "bank", paid_at: iso(now()) });
        await set("orders", order["id"], { state: "paid" });
        await until(async () => ((await wim.port.wallet()).packs[0]?.left === 5 ? true : undefined), "the pack", 60_000, 500);
        const [ahead, soon] = [await klass({ at: now() + 3 * DAY + HOUR }), await klass({ at: now() + 9 * HOUR })];
        for (const s of [ahead, soon]) await books(wim, s);
        await gone(wim, soon);
        const [what] = await wim.port.withdrawable();
        expect(what).toMatchObject({ kind: "pack", id: String(order["id"]) });
        expect(await wim.port.withdraw(what!, "Wim Zurueck", String(wim.row["email"]), "en-US")).toMatchObject({ used: 0, of: 5, refund: 120 });
        expect((await one(wim, ahead)).state).toBe("cancelled");
        await expect(wim.port.withdraw(what!, "Wim Zurueck", String(wim.row["email"]), "en-US")).rejects.toMatchObject({ why: "already" });
        await until(async () => ((await wim.port.wallet()).packs[0]!.state === "withdrawn" ? true : undefined), "the wallet says so", 30_000, 1_000);
        // Nothing pays for either class any more; the late one can't be had back.
        expect(await wim.port.mayBook(String(soon["id"]), null)).toMatchObject({ may: "no", holdings: [] });
        expect((await wim.port.mayBook(String(ahead["id"]), null)).holdings).toEqual([]);
        expect((await rows("withdrawals")).filter((w) => String(w["order_id"]) === String(order["id"]))).toHaveLength(1);
      }, 300_000);

      it("a buyer reads their order without what a withdrawal would give back, which falls as each class begins", async () => {
        const kim = await member("Kim Liest", {}, true);
        await buys(kim);
        const { refs } = await kim.client.config();
        const read = Object.entries(refs).filter(([name, r]) => /(^|_)orders_verified/.test(name) && r.actions.includes("read")).map(([name]) => name);
        expect(read.length).toBeGreaterThan(0);
        for (const name of read) for (const o of (await kim.client.list<Row>(name)).data) expect(Object.keys(o)).not.toEqual(expect.arrayContaining(["refund"]));
      }, 120_000);

      it("whatever they call themselves, whoever pays for a pack has it", async () => {
        const max = await member("Max Weber 2 / Hamburg", { email: `max.zwei.${engine}@fitness-members.dev` }, true);
        expect(await buys(max)).toMatchObject({ left: 5 });
        // A gift card's words too: too long is refused on the order, and what fits is never refused once it is paid.
        const gift = await make("orders", { person_id: max.row["id"], channel: "desk", proved: true });
        const card = (message: string) => ({ order_id: gift["id"], kind: "gift_card", gift_amount: 50, to_name: "Oma Erna 80", to_email: `oma.${engine}@fitness-members.dev`, message });
        expect((await owner.post(url("order_lines"), { values: card("x".repeat(201)) })).status).toBe(422);
        await make("order_lines", card(`For 10 classes / with love. ${"x ".repeat(100)}`.slice(0, 200)));
        await make("payments", { order_id: gift["id"], amount: 50, method: "bank", paid_at: iso(now()) });
        expect((await set("orders", gift["id"], { state: "paid" }))["state"]).toBe("paid");
        // And what can't be sold is said at the order: nobody pays first.
        const nomail = await make("people", { name: "Ohne Adresse", born_on: "1990-05-05", home_location_id: at.ottensen["id"] });
        expect(await refusedWith(staff.desk.port.desk.prepare({ person: String(nomail["id"]), pack: String(at.five["id"]) }))).not.toBe("nothing refused");
        expect((await rows("orders")).some((o) => String(o["person_id"]) === String(nomail["id"]))).toBe(false);
      }, 200_000);

      it("a children's class says its ages: none is made without them, and one from before is booked by nobody online", async () => {
        const refused = await owner.post(url("class_types"), { values: { name: "Kids Yoga", kind: "kids" } });
        expect(refused.status).toBe(422);
        expect((await owner.post(url("class_types"), { values: { name: "Kids Yoga", kind: "kids", age_from: 4 } })).status).toBe(422);
        const plain = await make("class_types", { name: "Old Kids Dance" });
        expect((await move("class_types", plain["id"], { kind: "kids" })).status).toBe(422);
        // As an update finds one: a children's class of a kind with no ages.
        const s = await klass({ class_type_id: plain["id"], kind: "kids", at: now() + 4 * DAY });
        expect([(await row("sessions", s["id"]))["kind"], Number((await row("sessions", s["id"]))["open_online"])]).toEqual(["kids", 0]);
        const [adult, jana] = [await member("Udo Fremd", {}, true), await member("Jana Eltern", {}, true)];
        await jana.port.addChild("Pia Eltern", "2019-05-02");
        const child = (await jana.port.me())!.children[0]!.id;
        for (const [m, forId] of [[adult, null], [jana, child]] as const) expect(await refusedWith(m.port.mayBook(String(s["id"]), forId))).not.toBe("nothing refused");
        // The kind says its ages: its classes to come have them, and the child can book.
        await set("class_types", plain["id"], { kind: "kids", age_from: 6, age_to: 9 });
        await until(async () => (Number((await row("sessions", s["id"]))["open_online"]) === 1 ? true : undefined), "the class has its ages", 150_000, 2_000);
        await until(async () => ((await jana.port.mayBook(String(s["id"]), child).catch(() => null)) !== null ? true : undefined), "open to the child", 30_000, 1_000);
        expect(ok(await owner.get<{ data: Row }>(`${url("sessions")}/${String(s["id"])}`)).data).toMatchObject({ age_from: 6, age_to: 9 });
      }, 400_000);
    }),
  );
});
