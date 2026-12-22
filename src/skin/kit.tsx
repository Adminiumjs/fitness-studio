/**
 * A STUDIO'S OWN SKIN PACKAGE, WORN BY THE MEMBER SIDE. Adminium hands it in the page's config; the kit loads it within its
 * time or not at all, before the first screen is drawn. `?skin=off` never loads one. Whatever is wrong with it (it doesn't
 * fit the contract, a file can't be read, a control it hides) is said in the console, and the page draws its own look.
 */
import type { SkinContract } from "@adminiumjs/skin-kit";
import { createSkinBoot, type SkinBoot, type SkinBootOptions } from "@adminiumjs/skin-kit/boot";
import { makeSlot } from "@adminiumjs/skin-kit/react";
import { useCallback, type ComponentType, type ReactNode } from "react";

import CONTRACT_JSON from "../../public/skin-contract.json" with { type: "json" };
import { ICONS } from "../components/icons.ts";
import { Icon } from "../components/ui.tsx";
import { useI18n } from "../i18n/index.tsx";
import type { MessageKey } from "../i18n/en.ts";
import type { MemberView } from "../surface-nav.ts";
import { hostsOf, useWide } from "./hosts.tsx";
import { OWN } from "./own.tsx";
import { FREE_VIEWS, type SlotId, type SlotProps } from "./props.ts";
import { followRoute, hrefOfRoute } from "./routes.ts";

/** The same file is served beside the page, where Adminium reads which skins fit. */
export const CONTRACT = CONTRACT_JSON as unknown as SkinContract;
type T = (key: MessageKey) => string;
export const WORDS: { [K in SlotId]: (t: T) => SlotProps[K]["t"] } = { header: (t) => ({ home: t("nav.timetable") }), announcement: () => ({}), footer: () => ({}) };

export const makeSkinBoot = (more: Pick<SkinBootOptions, "loadOptions" | "log" | "onNewer" | "rereadMs"> = {}): SkinBoot =>
  createSkinBoot(CONTRACT, {
    hosts: hostsOf,
    icon: (name, className) => (name in ICONS ? <span className={className}><Icon name={name as keyof typeof ICONS} size={18} /></span> : null),
    free: FREE_VIEWS,
    href: hrefOfRoute,
    follow: followRoute,
    ...more,
  });
export const SKIN: SkinBoot = makeSkinBoot();

const useT = (): T => useI18n().t as T;
const useDrawing = <K extends SlotId>(id: K): ComponentType<SlotProps[K]> => OWN[id] as unknown as ComponentType<SlotProps[K]>;
/** `<Slot id="header" props={…} />`: the worn skin's drawing of the slot, or the page's own. */
export const Slot = makeSlot<SlotProps, T>({ className: "m-slot", words: WORDS, useT, useDrawing });

/** Gives every slot below the loaded skin, for this screen. */
export function MemberSkin({ view, boot = SKIN, children }: { view: MemberView; boot?: SkinBoot; children: ReactNode }) {
  const { t, locale } = useI18n();
  // The hosts are read as the screen is drawn: on a phone the menu is not the header's.
  useWide();
  const words = useCallback((slot: string): Record<string, string> => (Object.hasOwn(WORDS, slot) ? { ...WORDS[slot as SlotId](t as T) } : {}), [t]);
  return <boot.Provider view={view} language={locale} words={words}>{children}</boot.Provider>;
}
/** Whether a screen's content keeps the page's own faces under a skin. */
export const isOwnScreen = (view: MemberView): boolean => SKIN.isRulesScreen(view);
