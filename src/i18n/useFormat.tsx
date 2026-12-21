/** Dates and money as the studio's pages write them, for every screen under it: its zone and currency, the page's language. */
import { createContext, useContext, useMemo, type ReactNode } from "react";

import { formatFor, type Format } from "./format.ts";
import { useI18n } from "./index.tsx";

const Ctx = createContext<Format>(formatFor("en-US", "UTC", "EUR"));

export function FormatProvider({ zone, currency, children }: { zone: string; currency: string; children: ReactNode }) {
  const { locale } = useI18n();
  const value = useMemo(() => formatFor(locale, zone, currency), [locale, zone, currency]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useFormat = (): Format => useContext(Ctx);
