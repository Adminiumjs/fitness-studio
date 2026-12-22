// @vitest-environment happy-dom
/**
 * The demo's five moves: each changes both sides of the one studio through the calls the screens use, and every figure is
 * what the sample's rules make of it. The card's words are there in eight languages, and nothing of the demo is in a build
 * Adminium serves (`surface.ts` folds it away).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { demoTypesMatch } from "@adminiumjs/app-kit/testing";
import { demoJsonIssues, DEMO_LOCALES } from "@adminiumjs/app-kit/demo";
import { buildDemoJson } from "@adminiumjs/app-kit/vite";

import studio from "../data/studio.json" with { type: "json" };
import { num, type Row } from "../data/rows.ts";
import { app } from "../state/app.ts";
import { staff } from "../staff/state.ts";
import { camera } from "../staff/useScanner.ts";
import { answer } from "./bridge.ts";
import { CARD_MESSAGES, DEMO_CARD } from "./card.ts";
import { clockLabel, later, move, moveTo, show, shownPlace, shownScreen, stage, startOver, theWorld, withoutCamera } from "./stage.ts";
import { DEMO_WORDS } from "./words.ts";
import { ANNA, DemoWorld, JANA, LENA, PAULA } from "./world.ts";

const deskRows = (w: DemoWorld, table: string, keep: (r: Row) => boolean) => w.studio.tables.get(table)!.filter(keep);
/** Both sides hold the same bookings: who is in which class, on which spot, in which state. */
const agree = (w: DemoWorld) => {
  const mine = w.member.made.map((b) => `${b.session} ${b.person} ${b.state} ${b.spot ?? ""} ${String(b.promoted)} ${String(b.refilled)}`).sort();
  const theirs = deskRows(w, "bookings", () => true).map((r) => `${String(r["session_id"])} ${String(r["person_id"])} ${String(r["state"])} ${String(r["spot_id"] ?? "")} ${String(r["promoted"])} ${String(r["refilled"])}`).sort();
  expect(mine).toEqual(theirs);
};
const lines = async (w: DemoWorld) => (await w.staffPort(ANNA).rows("earnings/lines")).filter((l) => l["source_row"] === w.taught);

describe("the demo's studio", () => {
  let w: DemoWorld;
  beforeEach(() => { w = new DemoWorld(); });

  it("starts on the sample's afternoon: the 18:00 is full, two wait, Lena first; Paula is in no class", async () => {
    agree(w);
    const [full] = deskRows(w, "sessions", (s) => s["id"] === w.full);
    expect(num(full!["booked"])).toBe(num(full!["places"]));
    expect(full).toMatchObject({ title: "Reformer Flow", waiting: 2, location_id: "L1" });
    expect(await w.memberPort().waiting()).toMatchObject([{ position: 1, of: 2, uses: "Ten Classes" }]);
    expect(deskRows(w, "bookings", (b) => b["person_id"] === PAULA)).toEqual([]);
  });

  it("1: a member cancels, and the list books Lena onto reformer 7 with her pack, on both sides", async () => {
    await w.memberCancels();
    agree(w);
    expect(w.movedUp).toMatchObject({ late: true, spared: true, person: LENA, spot: "R7", uses: "Ten Classes", left: 6 });
    const [row] = deskRows(w, "bookings", (b) => b["session_id"] === w.full && b["person_id"] === LENA);
    expect(row).toMatchObject({ state: "booked", spot_id: "R7", channel: "list", promoted: true, due: 0 });
    // The desk counts the same pack to the same number.
    expect((await w.staffPort("mia").desk.packs([LENA])).find((p) => p.name === "Ten Classes")!.left).toBe(6);
    expect(deskRows(w, "sessions", (s) => s["id"] === w.full)[0]).toMatchObject({ waiting: 1 });
    // Neither a mark nor a fee for a place that is filled at once.
    for (const t of ["strikes", "fees"]) expect(deskRows(w, t, (x) => x["booking_id"] === "b0023"), t).toEqual([]);
  });

  it("2: her pass opens an hour before, and the tablet lets her in by it", async () => {
    await w.memberCancels();
    expect(await w.passCode()).toBeNull();
    w.setClock(w.door);
    const code = (await w.passCode())!;
    const tablet = w.staffPort("kiosk-o");
    const entry = await tablet.desk.look(code, "");
    expect(entry).toMatchObject({ ok: true, first: "Lena", spot: "R7", title: "Reformer Flow" });
    if (entry.ok) await tablet.desk.letIn(entry.booking);
    agree(w);
    expect((await w.memberPort().bookings()).find((b) => b.sessionId === w.full)?.state).toBe("attended");
  });

  it("3: Anna marks her class as taught, and the line is there when 48 hours have passed, not before", async () => {
    await w.markTaught();
    expect(await lines(w)).toEqual([]);
    w.setClock(w.settles - 1);
    expect(await lines(w)).toEqual([]);
    w.setClock(w.settles);
    const [line] = await lines(w);
    const rule = studio.payRules.find((r) => r.instructor === ANNA)!;
    const heads = num(deskRows(w, "sessions", (s) => s["id"] === w.taught)[0]!["heads"])!;
    expect(heads).toBe(12);
    expect(line!["amount"]).toBe((rule.base! + rule.perHead! * (heads - rule.above!)) / 100);
    expect(line!["amount"]).toBe(42);
    // Back in the afternoon, it has not been posted.
    w.setClock(w.start);
    expect(await lines(w)).toEqual([]);
    expect(deskRows(w, "sessions", (s) => s["id"] === w.taught)[0]!["state"]).toBe("taught");
  });

  it("5: Jana books Saturday's class for Paula, and the desk at Winterhude has her", async () => {
    w.member.signInAs(JANA);
    const port = w.memberPort();
    const read = await port.mayBook(w.kids, PAULA);
    expect(read).toMatchObject({ may: "book", rules: null });
    await port.book({ sessionId: w.kids, forId: PAULA, with: { holding: read.holdings[0]!.key }, spotId: null, price: null, key: "one" });
    agree(w);
    const rows = await w.staffPort("emre").rows("bookings", { where: [{ column: "session_id", op: "eq", value: w.kids }, { column: "person_id", op: "eq", value: PAULA }] });
    expect(rows).toMatchObject([{ state: "booked", booked_by_id: JANA, way: "membership" }]);
  });

  it("carries what the desk does to the member: a place given up at the desk", async () => {
    await w.memberCancels();
    await w.staffPort("mia").desk.giveUp({ session: w.full, person: LENA });
    agree(w);
    expect((await w.memberPort().bookings()).find((b) => b.sessionId === w.full)?.state).not.toBe("booked");
  });
  it("lets somebody leave the list and join it again", async () => {
    const port = w.memberPort();
    await port.leaveList((await port.waiting())[0]!);
    expect(deskRows(w, "sessions", (s) => s["id"] === w.full)[0]).toMatchObject({ waiting: 1 });
    await port.joinList(w.full, null, "again");
    expect(deskRows(w, "sessions", (s) => s["id"] === w.full)[0]).toMatchObject({ waiting: 2 });
    expect((await port.waiting())[0]).toMatchObject({ position: 2 });
  });
});

describe("the page, as the card moves it", () => {
  beforeEach(async () => { await startOver(); });

  it("opens each of the card's screens on the person it names", async () => {
    for (const s of DEMO_CARD.screens) {
      await show(s.id as "lena");
      expect(shownScreen()).toBe(s.id);
    }
    await show("today");
    await moveTo("L2");
    expect([shownScreen(), shownPlace(), staff.get().port!.me().id]).toEqual(["today", "L2", "emre"]);
    await show("lena");
    await moveTo("L2");
    expect([shownScreen(), app.get().view, app.get().place]).toEqual(["lena", "timetable", "L2"]);
  });
  it("makes the moves in any order, and goes back from 48 hours later to the afternoon", async () => {
    await later();
    expect([shownScreen(), staff.get().view]).toEqual(["anna", "mypay"]);
    expect(clockLabel()).toBe("Sat 17 Oct, 10:20");
    await move("kids");
    expect(clockLabel()).toBe("Thu 15 Oct, 15:40");
    expect([shownScreen(), app.get().sheet, app.get().forId]).toEqual(["jana", theWorld().kids, PAULA]);
    await move("pass");
    expect(clockLabel()).toBe("Thu 15 Oct, 17:45");
    expect(app.get().view).toBe("pass");
    await move("cancel-desk");
    expect([shownScreen(), staff.get().rest]).toEqual(["desk", theWorld().full]);
    expect(stage.get().filled).not.toBeNull();
  });
  it("holds Lena's pass up to the tablet once it looks for one", async () => {
    withoutCamera();
    const seen: string[] = [];
    const held = move("scan");
    const off = setInterval(() => void camera.start(null as unknown as HTMLVideoElement, (code) => seen.push(code)).catch(() => undefined), 5);
    await held;
    clearInterval(off);
    expect(seen).toEqual([await theWorld().passCode()]);
  });
  it("starts over as on the first look", async () => {
    await move("cancel");
    await later();
    await answer({ type: "adminium:demo:reset", dv: 1 });
    expect([shownScreen(), clockLabel(), stage.get().told]).toEqual(["lena", "Thu 15 Oct, 15:40", null]);
    expect(await theWorld().memberPort().waiting()).toHaveLength(1);
  });
});

describe("the card", () => {
  it("is one the website takes", () => {
    const doc = buildDemoJson({ ...DEMO_CARD, messages: CARD_MESSAGES });
    expect(demoJsonIssues(doc, { appKey: "fitness", dir: "fitness-studio" })).toEqual([]);
    expect(demoTypesMatch(pathToFileURL(resolve("src/demo-types.ts")))).toBe(true);
    // The address the build is made for is the one that turns the demo on.
    expect(readFileSync("package.json", "utf8")).toContain(`--base=${doc.base}`);
    expect(readFileSync("src/surface.ts", "utf8")).toContain(`"${doc.base}"`);
  });
  it("speaks eight languages, with the same holes and bold marks", () => {
    expect(Object.keys(DEMO_WORDS).sort()).toEqual([...DEMO_LOCALES].sort());
    const holes = (s: string) => [...s.matchAll(/\{\w+\}|\*/g)].map((m) => m[0]).sort().join();
    for (const [tag, words] of Object.entries(DEMO_WORDS)) {
      expect(Object.keys(words)).toEqual(Object.keys(DEMO_WORDS["en-US"]!));
      for (const [k, v] of Object.entries(words)) expect(holes(v), `${tag} ${k}`).toBe(holes(DEMO_WORDS["en-US"]![k as "demo.note"]));
    }
    for (const [tag, words] of Object.entries(CARD_MESSAGES)) for (const k of ["demo.note", "demo.move.cancel", "demo.move.taught", "demo.move.kids", "demo.clock.later", "demo.clock.reset"]) expect(words[k], `${tag} ${k}`).not.toMatch(/[{}]|undefined/);
  });
  it("takes its times and hours from the sample", () => {
    expect(CARD_MESSAGES["en-US"]).toMatchObject({
      "demo.note": "Hafenlicht Studio is made up for this demo. Nothing is sent and nobody is charged.",
      "demo.move.cancel": "A member cancels the 18:00 class", "demo.move.taught": "Mark the 09:30 class as taught", "demo.clock.later": "48 hours later", "demo.clock.reset": "Back to Thu 15 Oct, 15:40", "demo.place.L2": "Winterhude",
    });
  });
});
