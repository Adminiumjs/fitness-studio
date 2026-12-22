/** The studio's own pages: the frame, the screen on show, the toast. Each screen is a chunk of its own. */
import { lazy, Suspense, useEffect, type ComponentType, type CSSProperties } from "react";

import { Shell } from "../components/Shell.tsx";
import { Loading, Offline } from "../components/States.tsx";
import { isBusy } from "../data/port.ts";
import type { House, MemberPort, Studio } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { FormatProvider } from "../i18n/useFormat.tsx";
import { heldAccent } from "../lib/accent.ts";
import { NotFound } from "../screens/member/NotFound.tsx";
import { MemberSkin, SKIN } from "../skin/kit.tsx";
import { app, refresh, useApp } from "../state/app.ts";
import type { MemberView } from "../surface-nav.ts";

export interface MemberScreenProps {
  port: MemberPort;
  studio: Studio;
  house: House;
  /** The screen's own part of the address, or null. */
  rest: string | null;
}
export const MEMBER_SCREENS: Partial<Record<MemberView, ComponentType<MemberScreenProps>>> = {
  timetable: lazy(() => import("../screens/member/Timetable.tsx")),
  types: lazy(() => import("../screens/member/ClassTypes.tsx")),
  type: lazy(() => import("../screens/member/ClassPage.tsx")),
  classes: lazy(() => import("../screens/member/MyClasses.tsx")),
  pass: lazy(() => import("../screens/member/Pass.tsx")),
  signin: lazy(() => import("../screens/member/SignIn.tsx")),
  prices: lazy(() => import("../screens/member/Prices.tsx")),
  join: lazy(() => import("../screens/member/Join.tsx")),
  membership: lazy(() => import("../screens/member/Membership.tsx")),
  claim: lazy(() => import("../screens/member/Claim.tsx")),
  account: lazy(() => import("../screens/member/Account.tsx")),
  family: lazy(() => import("../screens/member/Family.tsx")),
  cancel: lazy(() => import("../screens/member/Cancel.tsx")),
  withdraw: lazy(() => import("../screens/member/Withdraw.tsx")),
  proof: lazy(() => import("../screens/member/Proof.tsx")),
  legal: lazy(() => import("../screens/member/Legal.tsx")),
  help: lazy(() => import("../screens/member/Help.tsx")),
};

export function MemberApp() {
  const { t, locale, dir } = useI18n();
  const { port, studio, house, view, rest, offline, theme, toast } = useApp((s) => s);
  useEffect(() => {
    if (toast === null) return;
    const id = setTimeout(() => app.set({ toast: null }), 5000);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (studio !== null && typeof document !== "undefined") document.title = studio.name;
  }, [studio]);
  // A skin package's colours sit on the page itself, by the theme it says.
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
  }, [theme]);
  const worn = SKIN.useSkin() !== null;
  if (port === null) return null;
  const accent = theme === "light" && !worn ? heldAccent(studio?.accent ?? null) : null;
  const Screen = MEMBER_SCREENS[view];
  return (
    <div className="fs member" data-side="member" data-theme={theme} {...(studio === null || worn || studio.look === "tempo" ? {} : { "data-skin": studio.look })} dir={dir} lang={locale} style={accent === null ? undefined : ({ "--accent": accent } as CSSProperties)}>
      <FormatProvider zone={studio?.zone ?? "UTC"} currency={studio?.currency ?? "EUR"}>
        <MemberSkin view={view}>
          <Shell>
            {offline !== null ? (
              <>
                <h1 className="vh">{t(isBusy(offline.error) ? "state.busy" : "state.offline")}</h1>
                <Offline error={offline.error} onRetry={() => void refresh()} />
              </>
            ) : studio === null || house === null ? (
              <Loading />
            ) : Screen === undefined ? (
              <NotFound />
            ) : (
              <Suspense fallback={<Loading />}>
                <Screen port={port} studio={studio} house={house} rest={rest} />
              </Suspense>
            )}
          </Shell>
        </MemberSkin>
        <div role="status" aria-live="polite">
          {toast !== null ? <div className="toast">{toast}</div> : null}
        </div>
      </FormatProvider>
    </div>
  );
}
