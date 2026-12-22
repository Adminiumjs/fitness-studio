/**
 * What the demo's page shows: one side at a time of the one studio in `world.ts`, for the person the card names, and the
 * moves the card can make. A move goes through the calls the screens use; what comes of it is the sample's to say.
 *
 * Three moments: the studio's afternoon, the door a quarter of an hour before Lena's class, and Anna's class settled. From
 * the last one every other screen goes back to the moment before it.
 *
 * Demo build only.
 */
import { SAMPLE_ZONE } from "../data/sample.ts";
import { formatFor } from "../i18n/format.ts";
import { languageStore } from "../i18n/locale.ts";
import { app, go, refresh } from "../state/app.ts";
import { createStore, useStore } from "../state/store.ts";
import { enter } from "../staff/enter.ts";
import { goStaff, staff } from "../staff/state.ts";
import { camera } from "../staff/useScanner.ts";
import type { MemberView, StaffView } from "../surface-nav.ts";
import type { ScreenId } from "./card.ts";
import { ANNA, DemoWorld, DESK, JANA, KIOSK, LENA, PAULA, type MovedUp } from "./world.ts";

export interface Stage {
  side: "member" | "staff";
  /** Moves on when a screen is to be drawn afresh. */
  turn: number;
  /** What the list did, until its line is put away on that side. */
  told: MovedUp | null;
  filled: MovedUp | null;
}
export const stage = createStore<Stage>({ side: "member", turn: 0, told: null, filled: null });
export const useStage = <T,>(pick: (s: Stage) => T): T => useStore(stage, pick);

let world = new DemoWorld();
export const theWorld = (): DemoWorld => world;
/** The class the desk's screen is on: the full one, or the one Jana books. */
let story = world.full;
/** The moment every screen but "48 hours later" is at. */
let moment = world.start;
let place = "L1";
let atDesk = DESK["L1"]!;

const again = () => stage.set((s) => ({ turn: s.turn + 1 }));
const placeOf = (session: string) => String(world.studio.tables.get("sessions")!.find((s) => s["id"] === session)!["location_id"]);

function setMoment(to: number): void {
  moment = to;
  if (world.now() !== to) world.setClock(to);
}
async function asMember(person: string, view: MemberView, more: { forId?: string; place?: string; sheet?: string } = {}): Promise<void> {
  world.member.signInAs(person);
  app.set({ port: world.memberPort(), forId: more.forId ?? null, ...(more.place === undefined ? {} : { place: more.place }), toast: null });
  await refresh();
  go(view);
  if (more.sheet !== undefined) app.set({ sheet: more.sheet });
  stage.set((s) => ({ side: "member", turn: s.turn + 1 }));
}
async function asStaff(who: string, view: StaffView, rest: string | null = null): Promise<void> {
  const port = world.staffPort(who);
  staff.set({ port, toast: null });
  await enter(port);
  goStaff(view, rest);
  staff.set((s) => ({ version: s.version + 1 }));
  stage.set((s) => ({ side: "staff", turn: s.turn + 1 }));
}
const desk = (view: "today" | "session"): Promise<void> => {
  atDesk = DESK[view === "session" ? placeOf(story) : place]!;
  return asStaff(atDesk, view, view === "session" ? story : null);
};

// ── the tablet by the door: it has no camera here, and reads what the card holds up ──
let reader: ((code: string) => void) | null = null;
let waiting: ((read: (code: string) => void) => void) | null = null;
export function withoutCamera(): void {
  camera.start = async (_video, onCode) => {
    reader = onCode;
    waiting?.(onCode);
    throw Object.assign(new Error("no camera in the demo"), { name: "NotFoundError" });
  };
}
/** Once the tablet looks for a pass; or not at all, when it is switched off. */
const tablet = (): Promise<((code: string) => void) | null> =>
  new Promise((done) => {
    const late = setTimeout(() => { waiting = null; done(null); }, 3000);
    waiting = (read) => { waiting = null; clearTimeout(late); done(read); };
  });

// ── the card's screens and moves ──
export async function show(screen: ScreenId): Promise<void> {
  setMoment(moment);
  if (screen === "lena") await asMember(LENA, "classes");
  else if (screen === "jana") await asMember(JANA, "timetable", { forId: PAULA, place: placeOf(world.kids) });
  else if (screen === "desk") await desk("session");
  else if (screen === "kiosk") {
    atTheDoor();
    await asStaff(KIOSK, "today");
  } else if (screen === "anna") await asStaff(ANNA, "today");
  else await desk("today");
}
/** On her way in, Lena has long read that she got a place. */
function atTheDoor(): void {
  setMoment(world.door);
  stage.set({ told: null });
}
async function oneCancels(): Promise<void> {
  if (world.movedUp !== null) return;
  setMoment(world.start);
  await world.memberCancels();
  const up = theWorld().movedUp;
  stage.set({ told: up?.person === LENA ? up : null, filled: up });
}
export async function move(id: string): Promise<void> {
  if (id === "cancel" || id === "cancel-desk") {
    await oneCancels();
    story = world.full;
    await show(id === "cancel" ? "lena" : "desk");
  } else if (id === "pass") {
    await oneCancels();
    atTheDoor();
    await asMember(LENA, "pass");
  } else if (id === "scan") {
    await oneCancels();
    const ready = tablet();
    await show("kiosk");
    const [read, code] = await Promise.all([ready, world.passCode()]);
    // The tablet's own screen first, then the pass before it.
    await new Promise((done) => setTimeout(done, 0));
    if (code !== null && read !== null) (reader ?? read)(code);
  } else if (id === "taught") {
    setMoment(moment);
    await world.markTaught();
    await show("anna");
  } else if (id === "kids") {
    setMoment(moment);
    story = world.kids;
    place = placeOf(story);
    await asMember(JANA, "timetable", { forId: PAULA, place, sheet: story });
  }
}
/** 48 hours after the end of Anna's class, marked as taught if nobody had: her pay. */
export async function later(): Promise<void> {
  setMoment(moment);
  await world.markTaught();
  world.setClock(world.settles);
  await asStaff(ANNA, "mypay");
}
export async function moveTo(location: string): Promise<void> {
  if (DESK[location] === undefined) return;
  place = location;
  setMoment(moment);
  if (stage.get().side === "member") {
    const me = app.get().me?.id;
    await asMember(me === JANA ? JANA : LENA, "timetable", { place, ...(me === JANA ? { forId: PAULA } : {}) });
  } else await desk("today");
}
/** A new studio, as on the first look. The language and the light stay. */
export async function startOver(): Promise<void> {
  world = new DemoWorld();
  [story, moment, place, atDesk] = [world.full, world.start, "L1", DESK["L1"]!];
  stage.set({ told: null, filled: null });
  await asMember(LENA, "classes", { place });
  again();
}

// ── what the card is told ──
export function shownScreen(): ScreenId {
  if (stage.get().side === "member") return app.get().me?.id === JANA ? "jana" : "lena";
  const { port, view } = staff.get();
  const role = port?.me().role;
  return role === "kiosk" ? "kiosk" : role === "instructor" ? "anna" : view === "today" ? "today" : "desk";
}
export const shownPlace = (): string => (stage.get().side === "member" ? (app.get().place ?? place) : staff.get().port?.me().role === "desk" ? (atDesk === DESK["L2"] ? "L2" : "L1") : place);
export const clockLabel = (): string => formatFor(languageStore.get().language, SAMPLE_ZONE, "EUR").when(new Date(world.now()).toISOString());
export const setTheme = (theme: "light" | "dark"): void => {
  app.set({ theme });
  staff.set({ theme });
};
export const themeNow = (): "light" | "dark" => app.get().theme;
