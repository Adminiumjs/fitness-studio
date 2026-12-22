/**
 * WHAT A STUDIO'S OWN SKIN MAY DRAW ON THE MEMBER SIDE, AS TYPES.
 *
 * Three slots: the header, the one-line announcement under it, and the studio's part of the footer. A slot is given exactly
 * the props below, so a skin sees what the page chooses to show and never the studio's rows behind it. The built-in looks
 * (Tempo, Soft, Poster) are tokens and faces only and draw every slot the page's own way.
 *
 * Never a slot, whatever the look: the legal links under the footer with "Cancel a contract" and "Withdraw from contract",
 * the phone's tab bar, whom a guardian books for, and everything between the header and the footer. The timetable, booking,
 * paying and the pass are the page's own.
 *
 * `public/skin-contract.json` says the same as data, frozen for each release in `skin-contracts/`; `contract.test.ts` holds
 * the two together.
 */
import type { Image } from "@adminiumjs/skin-kit";

import type { MemberView } from "../surface-nav.ts";

export type { Image };
type Words<K extends string> = { readonly [k in K]: string };

export interface SlotProps {
  header: { brand: { name: string; logo: Image }; t: Words<"home"> };
  /** The studio's own line of plain words. On a screen that is no skin's to dress, the page draws its own. */
  announcement: { text: string; t: Words<never> };
  footer: {
    brand: { name: string; logo: Image };
    places: { name: string; address: string | null }[];
    /** The studio's e-mail as a `mailto:` target, and what the link says. */
    email: string | null;
    emailText: string;
    t: Words<never>;
  };
}
export type SlotId = keyof SlotProps;
export const SLOT_PROPS = {
  header: ["brand"],
  announcement: ["text"],
  footer: ["brand", "places", "email", "emailText"],
} as const satisfies { [K in SlotId]: readonly Exclude<keyof SlotProps[K], "t">[] };
export const SLOT_IDS = Object.keys(SLOT_PROPS) as SlotId[];

/** The page's own controls a header places and never changes: each keeps its behaviour, words and accessibility. */
export const HOST_IDS = ["nav", "place", "language", "account"] as const;
export type HostId = (typeof HOST_IDS)[number];
export const SLOT_HOSTS: Partial<Record<SlotId, readonly HostId[]>> = { header: HOST_IDS };
/** A header without one of these is not worn: a way round the pages, to the other location, to one's language, to one's account. */
export const REQUIRED_HOSTS: readonly (readonly HostId[])[] = [["nav"], ["place"], ["language"], ["account"]];

/** What draws on a screen that is the page's own. */
export const RULES_SLOTS = ["header", "footer"] as const satisfies readonly SlotId[];
/** The screens a skin may dress; every other one, and any added later, keeps the page's own faces. */
export const FREE_VIEWS = ["timetable", "types", "type", "help"] as const satisfies readonly MemberView[];
