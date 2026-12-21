/** The address of a member screen, for real links: opened in a new tab, copied, or read out as where it goes. */
import { pathForParam, pathForView } from "@adminiumjs/app-kit/url";
import type { SurfaceNavEntry, SurfaceParamEntry } from "@adminiumjs/app-kit/url";

import { SURFACE_NAV, SURFACE_PARAMS, type MemberView } from "../surface-nav.ts";

export const MEMBER_NAV = SURFACE_NAV.filter((e) => e.side === "customer") as unknown as readonly SurfaceNavEntry<MemberView>[];
export const MEMBER_PARAMS = SURFACE_PARAMS.filter((e) => e.side === "customer") as unknown as readonly SurfaceParamEntry<MemberView>[];

let base = "/";
/** Where this page is served, once the address is kept in step. */
export const setBase = (at: string): void => {
  base = at;
};
export const hrefOf = (view: MemberView, rest: string | null = null): string => `${base}${pathForParam(MEMBER_PARAMS, view, rest) ?? pathForView(MEMBER_NAV, view) ?? ""}`;
