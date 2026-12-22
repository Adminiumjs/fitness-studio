/**
 * The member side's state: the screen on show, the studio, who is signed in and for whom they are booking, the place they
 * picked, the look's light or dark, and a toast. One store; screens read it with `useApp`.
 */
import type { ReactNode } from "react";

import type { Booking, House, LegalShelf, Me, MemberPort, Studio, Waiting } from "../data/port.ts";
import type { MemberView } from "../surface-nav.ts";
import { createStore, useStore } from "./store.ts";

export interface Mine {
  bookings: Booking[];
  waiting: Waiting[];
}
export interface AppState {
  port: MemberPort | null;
  view: MemberView;
  /** The screen's own part of the address (a class type's id), or null. */
  rest: string | null;
  /** Where a visitor goes once signed in. */
  after: { view: MemberView; rest: string | null; sheet?: string } | null;
  /** A class to open the book sheet on. */
  sheet: string | null;
  studio: Studio | null;
  house: House | null;
  legal: LegalShelf;
  me: Me | null;
  mine: Mine;
  /** The child a guardian is booking for; null: themselves. */
  forId: string | null;
  /** The place on show, kept on this device. */
  place: string | null;
  /** The token of a sign-in link the page was opened with, taken once. */
  link: string | null;
  theme: "light" | "dark";
  /** The studio gave no answer: said in place of the screen, by what went wrong. */
  offline: { error: unknown } | null;
  toast: ReactNode | null;
}

export const EMPTY: Omit<AppState, "port"> = { view: "timetable", rest: null, after: null, sheet: null, studio: null, house: null, legal: {}, me: null, mine: { bookings: [], waiting: [] }, forId: null, place: null, link: null, theme: "light", offline: null, toast: null };
export const app = createStore<AppState>({ port: null, ...EMPTY });
export const useApp = <T,>(pick: (s: AppState) => T): T => useStore(app, pick);

export const go = (view: MemberView, rest: string | null = null): void => {
  app.set({ view, rest, sheet: null });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};
export const say = (toast: ReactNode): void => app.set({ toast });

const PLACE = "fitness-place";
export function keptPlace(): string | null {
  try {
    return globalThis.localStorage?.getItem(PLACE) ?? null;
  } catch {
    return null;
  }
}
export function pickPlace(id: string): void {
  app.set({ place: id });
  try {
    globalThis.localStorage?.setItem(PLACE, id);
  } catch {
    // no storage: the choice lasts for this page
  }
}

const NOTHING: Mine = { bookings: [], waiting: [] };
async function readMine(port: MemberPort, me: Me | null): Promise<Mine> {
  if (me === null) return NOTHING;
  const [bookings, waiting] = await Promise.all([port.bookings(), port.waiting()]);
  return { bookings, waiting };
}

/** The studio, who is signed in and what is theirs, read again: at the start, after a sign-in, after Try again. */
export async function refresh(): Promise<void> {
  const { port } = app.get();
  if (port === null) return;
  try {
    const [studio, house, me, legal] = await Promise.all([port.studio(), port.house(), port.me(), port.legal().catch((): LegalShelf => ({}))]);
    const mine = await readMine(port, me);
    const { place, forId } = app.get();
    const known = (id: string | null) => house.locations.some((l) => l.id === id);
    const shown = known(place) ? place : known(me?.homeLocationId ?? null) ? me!.homeLocationId : (house.locations[0]?.id ?? null);
    // Somebody new is at home where their timetable opens; under Account they choose another.
    const home = me !== null && me.homeLocationId === null && shown !== null && (await port.keepHome(shown).then(() => true, () => false)) ? { ...me, homeLocationId: shown } : me;
    app.set({ studio, house, me: home, legal, mine, place: shown, forId: me?.children.some((c) => c.id === forId) === true ? forId : null, offline: null });
  } catch (error) {
    app.set({ offline: { error } });
  }
}
/** One's own rows and standing again, after something changed. */
export async function refreshMine(): Promise<void> {
  const { port } = app.get();
  if (port === null) return;
  try {
    const me = await port.me();
    app.set({ me, mine: await readMine(port, me) });
  } catch (error) {
    app.set({ offline: { error } });
  }
}

/** Send a visitor to the sign-in, and back to where they were once signed in. */
export function signInThen(view: MemberView, rest: string | null = null): void {
  go("signin");
  app.set({ after: { view, rest } });
}
export async function signOut(everywhere: boolean): Promise<void> {
  const { port } = app.get();
  if (port === null) return;
  await port.signOut(everywhere);
  app.set({ me: null, mine: NOTHING, forId: null });
  go("timetable");
}
