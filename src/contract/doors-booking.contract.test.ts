/** THE BOOKING DOOR: signing in, what a member holds, waiting, cancelling late, and what a fee and a class called off leave. */
import { describe, expect, it } from "vitest";

import { Late, Refused } from "../data/port.ts";
import { ENGINES, serverVersion, until } from "../testing/contract-harness.ts";
import { payOnDemo, signedIn } from "../testing/member.ts";
import { DAY, HOUR, NOW, PORT_BASE, studioOn, why, type Member, type Row } from "../testing/studio.ts";

describe.skipIf(why !== null)(`booking${why === null ? ` (${serverVersion()})` : `, skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) =>
    describe.skipIf(!available)(`on ${engine}`, () => {
      const { server, owner, at, staff, now, later, iso, offset, url, rows, row, make, set, klass, person, enter, member, joined, buys, books, mine, refusedWith } = studioOn(engine, "booking", PORT_BASE);

      it("somebody new signs in with an address nobody had, and has a name once they sign the house rules", async () => {
        const email = `neu.hier.${engine}@fitness-members.dev`;
        const { port } = await signedIn(server, email, "de-DE", undefined, offset());
        expect(await port.me()).toMatchObject({ email, name: "" });
        await port.sign(1, "Neu Hier", null);
        expect(await port.me()).toMatchObject({ name: "Neu Hier" });
        expect((await rows("people")).filter((p) => p["email"] === email)).toMatchObject([{ made_by: "self", state: "active", language: "de-DE" }]);
        // At home nowhere, no desk finds them; kept once, by themselves, the desk there does and the other location's does not.
        const found = async (who: "desk" | "other") => (await staff[who].port.rows("people")).some((p) => p["email"] === email);
        expect(await found("desk")).toBe(false);
        await port.keepHome(String(at.ottensen["id"]));
        await port.keepHome(String(at.winterhude["id"]));
        expect((await port.me())!.homeLocationId).toBe(String(at.ottensen["id"]));
        expect([await found("desk"), await found("other")]).toEqual([true, false]);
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
        const [ana, ben, cem, dora] = [await member("Ana Voll", {}, true), await member("Ben Voll", {}, true), await member("Cem Wartet", {}, true), await member("Dora Wartet", { home_location_id: at.winterhude["id"] }, true)] as [Member, Member, Member, Member];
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
        // At home elsewhere, and named to the desk she waits at.
        expect((await staff.desk.port.rows("people")).map((p) => p["name"])).toContain("Dora Wartet");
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
        // Paid and booked is one save, the payment's own end another: until then a cancel is told to wait a moment.
        const cancel = async () => mara.port.cancel(paid, await mara.port.mayCancel(paid), false).catch((error: unknown) => { if (error instanceof Refused && error.refusal.why === "paying") return undefined; throw error; });
        expect(await until(cancel, "the payment to settle", 60_000, 500)).toEqual({ byStudio: false });
        // Adminium gives it back itself: nothing for the studio to do. (The demo service takes no refund, so none is seen to land.)
        expect(Number((await row("bookings", paid.id))["to_give_back"])).toBe(0);
        const open = await klass({ class_type_id: at.openDay["id"] });
        expect((await mara.port.mayBook(String(open["id"]), null)).may).toBe("book");
      }, 300_000);

      it("a group made after the timetable covers the classes already in it, and one that is used stays", async () => {
        const kind = await make("class_types", { name: "Reformer Flow" });
        const s = await klass({ class_type_id: kind["id"] });
        const group = await make("class_groups", { name: "Reformer" });
        await set("class_types", kind["id"], { group_id: group["id"] });
        await until(async () => (String((await row("sessions", s["id"]))["group_id"]) === String(group["id"]) ? true : undefined), "the class in the group", 60_000, 500);
        const pack = await make("pack_products", { name: "Reformer Five", price: 150, classes: 5, valid_days: 365, covers: "category", group_id: group["id"] });
        const rosa = await member("Rosa Gruppe", {}, true);
        expect(await buys(rosa, pack)).toMatchObject({ name: "Reformer Five", left: 5 });
        expect(await books(rosa, s)).toMatchObject({ state: "booked" });
        expect((await rosa.port.mayBook(String((await klass())["id"]), null)).holdings).toEqual([]);
        // Another class joins the group: what was sold is good for it too.
        await set("class_types", at.yoga["id"], { group_id: group["id"] });
        const mat = await klass();
        expect(await books(rosa, mat)).toMatchObject({ state: "booked" });
        await set("class_types", at.yoga["id"], { group_id: null });
        const remove = async (id: unknown, who = owner) => who.delete(`${url("class_groups")}/${String(id)}`).then((r) => (r.status === 409 ? r.code : r.status));
        expect(await remove(group["id"])).toBe("CONFLICT");
        // Out of its class and its pack, it is still what was sold and booked.
        await set("class_types", kind["id"], { group_id: null });
        await set("pack_products", pack["id"], { covers: "item", class_type_id: kind["id"], group_id: null });
        expect(await remove(group["id"])).toBe("CONFLICT");
        const spare = await make("class_groups", { name: "Spare" });
        for (const who of [staff.manager.caller, staff.desk.caller, staff.anna.caller]) expect(await remove(spare["id"], who)).toBe(403);
        expect(await remove(spare["id"])).toBe(200);
        expect((await staff.manager.caller.post(url("class_groups"), { values: { name: "Mine" } })).status).toBe(403);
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
        // An owner's rehearsal opens a test payment for the fee, and the fee is still to pay.
        expect((await back.port.wallet()).payOnline).toBe(true);
        expect((await back.port.pay({ fee: String(refused["id"]) })).url).toMatch(/^http/);
        // Anybody else here: no service takes money, so their page offers no payment, and a press on an older page says to ask.
        const own = await enter(omar.row);
        expect(await own.port.wallet()).toMatchObject({ payOnline: false, fees: [{ state: "unpaid", amount: 10 }] });
        const no = await own.port.pay({ fee: String(refused["id"]) }).then(() => null, (error: unknown) => error);
        expect(no).toBeInstanceOf(Refused);
        expect((no as { cause?: { params?: { reason?: string } } }).cause?.params?.reason).toBe("off");
        // (It is paid outside, and written down.)
        expect((await row("fees", refused["id"]))["state"]).toBe("unpaid");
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
    }),
  );
});
