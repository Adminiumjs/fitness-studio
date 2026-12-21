/**
 * One read for a screen: loading, ready, a door that waits, or an error (the studio can't be reached). A new read keeps
 * the old value on the page until it answers; an answer to a question no longer asked is dropped.
 */
import { useCallback, useEffect, useState } from "react";

import type { DoorId } from "../data/doors.ts";
import { WaitingDoor } from "../data/port.ts";

export type Async<T> = { status: "loading" } | { status: "ready"; value: T } | { status: "waiting"; door: DoorId } | { status: "error"; error: unknown };

export function useAsync<T>(read: () => Promise<T>, deps: readonly unknown[]): Async<T> & { reload: () => void } {
  const [state, setState] = useState<Async<T>>({ status: "loading" });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => (s.status === "ready" ? s : { status: "loading" }));
    read().then(
      (value) => live && setState({ status: "ready", value }),
      (error: unknown) => live && setState(error instanceof WaitingDoor ? { status: "waiting", door: error.door } : { status: "error", error }),
    );
    return () => {
      live = false;
    };
    // The caller names what the read depends on.
  }, [...deps, n]);
  const reload = useCallback(() => setN((x) => x + 1), []);
  return { ...state, reload };
}
