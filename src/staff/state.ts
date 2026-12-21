/** The staff side's state: the port, the screen on show, the location picked, whether Adminium frames the page, a toast. */
import type { ReactNode } from "react";

import { createStore, useStore } from "../state/store.ts";
import type { StaffView } from "../surface-nav.ts";
import type { StaffPort } from "./port.ts";

export interface StaffState {
  port: StaffPort | null;
  view: StaffView;
  /** The screen's own part of the address (a class's id), or null. */
  rest: string | null;
  studio: string;
  /** The locations this person works at, by the rows they may read; the one on show, or null for all of theirs. */
  places: { id: string; name: string }[];
  place: string | null;
  /** Adminium's sidebar holds the menu, so the app draws none. */
  embedded: boolean;
  theme: "light" | "dark";
  toast: ReactNode | null;
  menuOpen: boolean;
  /** Moves on after each write, so every read on the page is asked again. */
  version: number;
}
export const staff = createStore<StaffState>({ port: null, view: "today", rest: null, studio: "", places: [], place: null, embedded: false, theme: "light", toast: null, menuOpen: false, version: 0 });
export const useStaff = <T,>(pick: (s: StaffState) => T): T => useStore(staff, pick);

export const goStaff = (view: StaffView, rest: string | null = null): void => {
  staff.set({ view, rest, menuOpen: false });
  if (typeof window !== "undefined") window.scrollTo?.(0, 0);
};
export const tell = (toast: ReactNode): void => staff.set({ toast });
export const changed = (): void => staff.set((s) => ({ version: s.version + 1 }));
