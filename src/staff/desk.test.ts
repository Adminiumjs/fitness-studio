/** The desk's doors: each that waits names why, a live page never pretends one worked, and the sample judges as Adminium does. */
import { describe, expect, it } from "vitest";

import { SAMPLE_ZONE } from "../data/sample.ts";
import { instantIn } from "../i18n/format.ts";
import { PENDING } from "../manifest/pending.ts";
import { DeskRefused, DoorWaits, isOpen, STAFF_DOOR_IDS, STAFF_DOORS, type StaffDoorId } from "./desk.ts";
import { liveStaff } from "./live.ts";
import { sampleStaff } from "./sample.ts";

const FULL = "s1015-1800-ref";
const LATER = "s1015-1900-ref";
const clock = (moment: string) => Date.parse(instantIn(moment.slice(0, 10), moment.slice(11), SAMPLE_ZONE));

const config = (more: Record<string, unknown> = {}) => ({ tables: {}, connectionId: "c", installId: null, csrfToken: "t", now: null, access: null, addOns: {}, publicKeys: {}, user: null, ...more }) as never;
const says = (answer: unknown, asked: string[] = []) => (async (url: string) => { asked.push(String(url)); return new Response(JSON.stringify(answer), { status: 200, headers: { "content-type": "application/json" } }); }) as never;

describe("the doors that wait", () => {
  it("each names its reason", () => {
    for (const id of STAFF_DOOR_IDS) if (!isOpen(id)) expect(PENDING.map((p) => p.id), id).toContain((STAFF_DOORS[id] as { waits?: string }).waits);
  });
  it("a live page says a door waits, and does nothing", async () => {
    const { desk } = liveStaff(config(), async () => null, (() => { throw new Error("nothing is asked"); }) as never);
    const calls: Partial<Record<StaffDoorId, () => Promise<unknown>>> = { list: () => desk.verdicts("1") };
    for (const door of STAFF_DOOR_IDS) if (!isOpen(door)) await expect(calls[door]!(), door).rejects.toMatchObject({ door });
  });
  it("a shut door of the sample waits as well", async () => {
    await expect(sampleStaff("mia", { without: ["book"] }).desk.sheet(FULL, { person: "lena" })).rejects.toBeInstanceOf(DoorWaits);
  });
  it.todo("list: whether each person waiting would be booked now");
});

describe("a live page", () => {
  it("reads a key as text, as it stands in an address and in the list of locations", async () => {
    const live = liveStaff(config({ tables: { sessions: "fitness_sessions" } }), async () => null, says({ data: [{ id: 7, location_id: 2, title: "Mat Pilates", places: 22, slot_id: null }] }));
    expect(await live.rows("sessions")).toEqual([{ id: "7", location_id: "2", title: "Mat Pilates", places: 22, slot_id: null }]);
  });
  it("never calls somebody of another location nobody, where there is no class to ask the booking door beside", async () => {
    const as = (slug: string, tables: Record<string, string[]>) => liveStaff(config({ tables: { people: "fitness_people", settings: "fitness_settings", sessions: "fitness_sessions" }, access: { roles: [{ slug }], tables } }), async () => null, says({ data: [] }));
    await expect(as("fitness-desk", {}).desk.find("a@example.com")).rejects.toMatchObject({ door: "book" });
    expect(await as("admin", { fitness_settings: ["read", "update"] }).desk.find("a@example.com")).toBeNull();
  });
  it("a tablet with no key of its own is switched off, and lets nobody in", async () => {
    const asked: string[] = [];
    const { desk } = liveStaff(config({ access: { roles: [{ slug: "fitness-kiosk" }], tables: {} } }), async () => null, says({}, asked));
    expect(await desk.kiosk()).toMatchObject({ on: false });
    expect(await desk.look("ABCD", "")).toEqual({ ok: false, why: "none", person: null });
    expect(asked).toEqual([]);
  });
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
    expect(fees[0]).toMatchObject({ amount: 10, state: "waiting" });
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
