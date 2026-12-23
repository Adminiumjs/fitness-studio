/** One read for a staff screen, one press, and Adminium's refusals in words. */
import { useCallback, useEffect, useRef, useState } from "react";

import type { T } from "../i18n/index.tsx";
import type { MessageKey } from "../i18n/en.ts";
import { isBusy } from "../data/port.ts";
import { DeskRefused, DoorWaits, type StaffDoorId } from "./desk.ts";
import { changed, useStaff } from "./state.ts";

type State<V> = { status: "loading" } | { status: "ready"; value: V } | { status: "waiting"; door: StaffDoorId } | { status: "error"; error: unknown };
export type Read<V> = State<V> & { reload: () => void };

/** Read again when what it depends on changes, and after every write of this page; the old answer stays up meanwhile. */
export function useRead<V>(read: () => Promise<V>, deps: readonly unknown[]): Read<V> {
  const [state, setState] = useState<State<V>>({ status: "loading" });
  const [n, setN] = useState(0);
  const version = useStaff((s) => s.version);
  useEffect(() => {
    let live = true;
    setState((s) => (s.status === "ready" ? s : { status: "loading" }));
    read().then(
      (value) => live && setState({ status: "ready", value }),
      (error: unknown) => live && setState(error instanceof DoorWaits ? { status: "waiting", door: error.door } : { status: "error", error }),
    );
    return () => {
      live = false;
    };
    // The caller names what the read depends on.
  }, [...deps, n, version]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return { ...state, reload };
}
export const valueOf = <V,>(read: Read<V>): V | null => (read.status === "ready" ? read.value : null);

/** A press that writes: one at a time, its problem kept to be said, and every read of the page asked again once it is done. */
export function usePress(): { busy: boolean; error: unknown; press: (run: () => Promise<void>) => Promise<boolean>; clear: () => void } {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const on = useRef(false);
  const press = useCallback(async (run: () => Promise<void>) => {
    if (on.current) return false;
    on.current = true;
    setBusy(true);
    setError(null);
    try {
      await run();
      return true;
    } catch (e) {
      setError(e);
      return false;
    } finally {
      on.current = false;
      setBusy(false);
      changed();
    }
  }, []);
  return { busy, error, press, clear: () => setError(null) };
}

const BY_CODE: Record<string, MessageKey> = {
  FORBIDDEN: "err.right", FORBIDDEN_COLUMN: "err.right", FORBIDDEN_VALUE: "err.right", RBAC_DENIED: "err.right", FORBIDDEN_FIELD: "err.right",
  NOT_FOUND: "err.gone", STATE_MOVE: "err.move", STATE_LOCKED: "err.move", STATE_TOO_EARLY: "err.early", STATE_TOO_LATE: "err.late",
  UNIQUE: "err.twice", UNIQUE_VIOLATION: "err.twice", REFERENCED: "err.used", BOOKING_TAKEN: "err.taken", CAPACITY_FULL: "refusal.full", CAPACITY_BUSY: "err.busy", BOOK_DOOR_ONLY: "err.right",
};
/** Why something did not happen, in the reader's words. What this page has no words for says so, with Adminium's own. */
export function sayError(t: T, error: unknown): string {
  if (error instanceof DoorWaits) return t(`waits.${error.door}`);
  if (error instanceof DeskRefused) return t(refusalKey(error.refusal.reason));
  const e = error as { code?: unknown; status?: unknown; message?: unknown; name?: unknown } | null;
  const code = typeof e?.code === "string" ? e.code : "";
  if ((e as { details?: { reason?: unknown } } | null)?.details?.reason === "not-there") return t("sub.notThere");
  if (BY_CODE[code] !== undefined) return t(BY_CODE[code]);
  if (e?.status === 403) return t("err.right");
  if (isBusy(error)) return t("err.many");
  if (error instanceof TypeError || e?.name === "NoAnswerError") return t("err.reach");
  return typeof e?.message === "string" && e.message !== "" && typeof e.status === "number" ? t("err.said", { words: e.message }) : t("err.other");
}
const REFUSALS = ["full", "blocked", "owes", "age", "age-unknown", "booked", "overlap", "over", "week", "month", "starts", "paused", "past-due", "ends", "spot-taken", "nothing", "nobody", "not-booked", "paying"] as const;
export type Reason = (typeof REFUSALS)[number];
/** Adminium's word for a refusal as a sentence of the desk; an unknown one says to look in Adminium. */
export const refusalKey = (reason: string): MessageKey => (REFUSALS.includes(reason as Reason) ? `refusal.${reason as Reason}` : (ALIKE[reason] ?? "refusal.other"));
const ALIKE: Record<string, MessageKey> = {
  started: "refusal.over", closed: "refusal.over", spot: "refusal.spot-taken", cover: "refusal.nothing", "no-membership": "refusal.nothing", "no-pack": "refusal.nothing", "pack-cover": "refusal.nothing", "pack-from": "refusal.nothing",
  "pack-ends": "refusal.nothing", "used-up": "refusal.nothing", pack: "refusal.nothing", "not-sold": "refusal.nothing",
};
