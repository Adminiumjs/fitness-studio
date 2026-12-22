/** The desk's doors: each that waits names why, a live page never pretends one worked, and the sample judges as Adminium does. */
import { describe, expect, it } from "vitest";

import { SAMPLE_ZONE } from "../data/sample.ts";
import { instantIn } from "../i18n/format.ts";
import { PENDING } from "../manifest/pending.ts";
import { DeskRefused, DoorWaits, STAFF_DOOR_IDS, STAFF_DOORS, type StaffDoorId } from "./desk.ts";
import { liveStaff } from "./live.ts";
import { sampleStaff } from "./sample.ts";

const FULL = "s1015-1800-ref";
const LATER = "s1015-1900-ref";
const clock = (moment: string) => Date.parse(instantIn(moment.slice(0, 10), moment.slice(11), SAMPLE_ZONE));

describe("the doors that wait", () => {
  it("each names its reason", () => {
    for (const id of STAFF_DOOR_IDS) expect(PENDING.some((p) => p.id === (STAFF_DOORS[id] as { waits?: string }).waits), id).toBe(true);
  });
  it("a live page says a door waits, and does nothing", async () => {
    const live = liveStaff({ tables: {}, connectionId: "c", installId: null, csrfToken: "t", now: null, access: null, addOns: {}, user: null } as never, async () => null, (() => { throw new Error("nothing is asked"); }) as never);
    const { desk } = live;
    const calls: [StaffDoorId, () => Promise<unknown>][] = [
      ["book", () => desk.sheet("1", { person: "1" })], ["book", () => desk.book({ session: "1", person: "1" })], ["book", () => desk.giveUp({ session: "1", person: "1" })], ["book", () => desk.moveSpot({ session: "1", person: "1", spot: "1" })],
      ["list", () => desk.verdicts("1")], ["pass", () => desk.look("x", "1")], ["pass", () => desk.kiosk()], ["sign", () => desk.signRules("1", "x")], ["preview", () => desk.previewSlot({}, null)], ["preview", () => desk.previewClosure({}, null)],
      ["holidays", () => desk.holidays()], ["sell", () => desk.prepare({ person: "1", pack: "1" })], ["health", () => desk.health("1", "1")], ["proof", () => desk.proof("1")],
    ];
    for (const [door, call] of calls) await expect(call(), door).rejects.toMatchObject({ door });
    // A pack's locations and a substitute are saved on their rows: the page asks whether they are kept, and calls no door.
    expect(new Set([...calls.map(([d]) => d), "packPlaces", "substitute"])).toEqual(new Set(STAFF_DOOR_IDS));
  });
  it("a shut door of the sample waits as well", async () => {
    await expect(sampleStaff("mia", { without: ["book"] }).desk.sheet(FULL, { person: "lena" })).rejects.toBeInstanceOf(DoorWaits);
  });
  it("reads a key as text, as it stands in an address and in the list of locations", async () => {
    const answer = { data: [{ id: 7, location_id: 2, title: "Mat Pilates", places: 22, slot_id: null }] };
    const live = liveStaff({ tables: { sessions: "fitness_sessions" }, connectionId: "c", installId: null, csrfToken: "t", now: null, access: null, addOns: {}, user: null } as never, async () => null, (async () => new Response(JSON.stringify(answer), { status: 200, headers: { "content-type": "application/json" } })) as never);
    expect(await live.rows("sessions")).toEqual([{ id: "7", location_id: "2", title: "Mat Pilates", places: 22, slot_id: null }]);
  });
  it("never calls somebody of another location nobody", async () => {
    const nobody = (async () => new Response(JSON.stringify({ data: [] }), { status: 200, headers: { "content-type": "application/json" } })) as never;
    const as = (slug: string, tables: Record<string, string[]>) => liveStaff({ tables: { people: "fitness_people", settings: "fitness_settings" }, connectionId: "c", installId: null, csrfToken: "t", now: null, access: { roles: [{ slug }], tables }, addOns: {}, user: null } as never, async () => null, nobody);
    await expect(as("fitness-desk", {}).desk.find("a@example.com")).rejects.toMatchObject({ door: "book" });
    expect(await as("admin", { fitness_settings: ["read", "update"] }).desk.find("a@example.com")).toBeNull();
  });
  it.todo("book: the desk's sheet, a place by what somebody holds, a cancel and another spot, on Adminium's own door");
  it.todo("list: whether each person waiting would be booked now");
  it.todo("look-up: a pass read at the desk and on the tablet, never showing the code");
  it.todo("sign: the house rules signed on the tablet, stamped by Adminium");
  it.todo("timetable: `STAFF_DOORS.preview` opened on an Adminium with the word: the preview of a changed weekly class and of a closure");
  it.todo("substitute: a manager gives a class of their location to somebody else who may teach it");
  it.todo("sell: a purchase prepared at the desk and opened by its link; a pack paid at the desk");
  it.todo("pack-scope: a pack sold for some locations is refused at the others");
  it.todo("special: health answers shared with whoever teaches the class");
  it.todo("proof-door: the proof of a serious reason, deleted at the decision");
  it.todo("holidays: public holidays copied into closures");
});

describe("the desk of the sample studio", () => {
  it("says who would come off the list, and why not", async () => {
    const mia = sampleStaff("mia");
    const rows = await mia.rows("waiting_list", { where: [{ column: "session_id", op: "eq", value: FULL }] });
    const verdicts = await mia.desk.verdicts(FULL);
    const by = Object.fromEntries([...verdicts].map(([id, v]) => [String(rows.find((r) => r["id"] === id)!["person_id"]), v]));
    expect(by["lena"]).toMatchObject({ then: "booked", holds: { name: "Ten Classes", left: 7 } });
    expect(by["tim"]).toMatchObject({ then: "passed", holds: null });
  });
  it("a late cancel frees the place for the next in line, and then costs nothing", async () => {
    const mia = sampleStaff("mia");
    await mia.desk.giveUp({ session: FULL, person: "svenja-paulsen" });
    const bookings = await mia.rows("bookings", { where: [{ column: "session_id", op: "eq", value: FULL }] });
    expect(bookings.find((b) => b["person_id"] === "lena")).toMatchObject({ state: "booked", promoted: true, spot_id: "R7" });
    expect(bookings.find((b) => b["person_id"] === "svenja-paulsen")).toMatchObject({ state: "late_cancelled", refilled: true, marks: 0 });
    expect((await mia.desk.packs(["lena"])).find((p) => p.name === "Ten Classes")?.left).toBe(6);
  });
  it("refuses with Adminium's word for why", async () => {
    const mia = sampleStaff("mia");
    await expect(mia.desk.book({ session: FULL, person: "yusuf" })).rejects.toMatchObject({ refusal: { reason: "blocked" } });
    await expect(mia.desk.book({ session: FULL, person: "daniel" })).rejects.toMatchObject({ refusal: { reason: "full" } });
    await expect(mia.desk.sheet(LATER, { exact: "nobody@example.com" })).rejects.toBeInstanceOf(DeskRefused);
  });
  it("a walk-in after the start is in, never missed", async () => {
    const mia = sampleStaff("mia", { now: clock("2026-10-15T19:12") });
    await mia.desk.book({ session: LATER, person: "daniel" });
    const [b] = await mia.rows("bookings", { where: [{ column: "session_id", op: "eq", value: LATER }, { column: "person_id", op: "eq", value: "daniel" }] });
    expect(b!["state"]).toBe("attended");
  });
  it("a pass is good for its class, at its location, from an hour before", async () => {
    const svenja = "svenja.paulsen@example.com";
    expect(await sampleStaff("mia").desk.look(svenja, "L1")).toMatchObject({ ok: false, why: "early" });
    expect(await sampleStaff("mia", { now: clock("2026-10-15T17:05") }).desk.look(svenja, "L1")).toMatchObject({ ok: true, spot: "R7" });
    expect(await sampleStaff("mia", { now: clock("2026-10-15T17:05") }).desk.look("greta.lind@example.com", "L1")).toMatchObject({ ok: false, why: "elsewhere" });
    expect(await sampleStaff("mia", { now: clock("2026-10-15T17:05") }).desk.look("marlene.otto@example.com", "L1")).toMatchObject({ ok: false, why: "rules" });
  });
  it("a tablet names nobody it turns away", async () => {
    const tablet = sampleStaff("kiosk-o", { now: clock("2026-10-15T17:05") }).desk;
    const no = await tablet.look("greta.lind@example.com", "L1");
    expect(no).toEqual({ ok: false, why: "elsewhere", person: null });
    expect(await tablet.look("svenja.paulsen@example.com", "L1")).toMatchObject({ ok: true, first: "Svenja", person: null, used: null });
  });
  it("marking somebody missed leaves a mark and a fee, once", async () => {
    const mia = sampleStaff("mia", { now: clock("2026-10-15T18:15") });
    const [b] = await mia.rows("bookings", { where: [{ column: "session_id", op: "eq", value: FULL }, { column: "person_id", op: "eq", value: "wiebke-janssen" }] });
    await mia.update("bookings", String(b!["id"]), { state: "no_show" });
    const fees = await mia.rows("fees", { where: [{ column: "booking_id", op: "eq", value: b!["id"] }] });
    expect(fees).toHaveLength(1);
    // A day after the class it can no longer be waived.
    expect(fees[0]).toMatchObject({ amount: 10, state: "waiting", waive_until: new Date(clock("2026-10-16T18:00")).toISOString() });
  });
  it("only the owner reads a serious reason", async () => {
    expect((await sampleStaff("katrin").desk.requests())[0]).toMatchObject({ member: "m010", state: "open" });
    for (const as of ["jonas", "mia", "anna"]) await expect(sampleStaff(as).desk.requests()).rejects.toThrow();
    expect((await sampleStaff("mia").desk.panel("m010"))?.waiting).toBe(true);
  });
  it("a slot's change says what happens to each class", async () => {
    const jonas = sampleStaff("jonas");
    const p = await jonas.desk.previewSlot({ starts: "18:30" }, "T13");
    expect(p.counts.moved).toBeGreaterThan(0);
    expect(p.rows.every((r) => r.startsAt?.endsWith("T16:30:00.000Z") === true || r.startsAt?.endsWith("T17:30:00.000Z") === true)).toBe(true);
  });
});
