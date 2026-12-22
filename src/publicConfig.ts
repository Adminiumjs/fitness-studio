/**
 * Where a live member side finds its Adminium: the address and key it was built with; else, served by Adminium, the
 * config document at its own mount; else nowhere. The reading is the public client's.
 */
import { resolveCustomerConfig, type CustomerConfig } from "@adminiumjs/public-client/config";

import { HOSTED, SURFACE_SIDE } from "./surface.ts";

/** The config, with its whole document handed on; `"closed"` while the studio has switched its pages off, or null when there is none to find. */
export function memberConfig(onDocument?: (doc: unknown) => void): Promise<CustomerConfig | "closed" | null> {
  return resolveCustomerConfig({
    baked: { baseUrl: import.meta.env.VITE_ADMINIUM_API_BASE_URL, publishableKey: import.meta.env.VITE_ADMINIUM_PUBLISHABLE_KEY },
    hosted: HOSTED && SURFACE_SIDE === "customer",
    base: import.meta.env.BASE_URL,
    pathname: location.pathname,
    ...(onDocument === undefined ? {} : { onDocument }),
  });
}
