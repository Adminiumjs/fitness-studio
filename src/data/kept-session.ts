/**
 * The sign-in, kept while this tab is open: across a reload, and across the trip to the payment page and back. It ends with
 * the tab. "Keep me signed in on this device" is another thing, and Adminium's own.
 */
import type { HeldSession } from "@adminiumjs/public-client";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** The tab's own store, or nothing where the browser gives none (a private window, storage switched off). */
const tab = (): Store | null => {
  try {
    return globalThis.sessionStorage;
  } catch {
    return null;
  }
};

export function keptSession(publishableKey: string, store: Store | null = tab()): { session?: HeldSession; onSessionChange: (held: HeldSession | null) => void } {
  const slot = `fitness-session:${publishableKey.slice(0, 24)}`;
  let session: HeldSession | undefined;
  try {
    const held = JSON.parse(store?.getItem(slot) ?? "null") as HeldSession | null;
    if (typeof held?.token === "string") session = held;
  } catch {
    // what is there is not ours to read
  }
  return {
    ...(session === undefined ? {} : { session }),
    onSessionChange: (held) => {
      try {
        if (held === null) store?.removeItem(slot);
        else store?.setItem(slot, JSON.stringify(held));
      } catch {
        // a full or closed store: the sign-in lasts until the page is left
      }
    },
  };
}
