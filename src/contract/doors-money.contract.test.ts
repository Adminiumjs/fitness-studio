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
        await staff.desk.port.desk.prepare({ person: String(uwe.row["id"]), pack: String(at.five["id"]) });
        const order = (await rows("orders")).find((o) => String(o["person_id"]) === String(uwe.row["id"]))!;
        expect(order["usable_from"]).toBeNull();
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
        const s = await klass({ class_type_id: plain["id"], kind: "kids" });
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
