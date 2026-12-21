/** The staff side: the frame and the screen on show. A screen a person's role does not hold opens their first one instead. */
import { lazy, Suspense, useEffect } from "react";

import { Loading, Nothing } from "../components/States.tsx";
import { useI18n } from "../i18n/index.tsx";
import { FormatProvider } from "../i18n/useFormat.tsx";
import { Frame, Page } from "../staff/Frame.tsx";
import { mayOpen, ROLE_MENU } from "../staff/nav.ts";
import { goStaff, staff, useStaff } from "../staff/state.ts";
import { STAFF_SCREENS } from "./staffScreens.ts";

const Kiosk = lazy(() => import("../screens/staff/Kiosk.tsx"));

export function StaffApp() {
  const { t } = useI18n();
  const { port, view, rest, toast } = useStaff((s) => s);
  const me = port?.me() ?? null;
  const allowed = me?.role != null && mayOpen(me.role, view) && STAFF_SCREENS[view] !== undefined;
  const first = me?.role == null ? undefined : ROLE_MENU[me.role].find((i) => STAFF_SCREENS[i.view] !== undefined)?.view;
  useEffect(() => {
    if (me?.role !== "kiosk" && !allowed && first !== undefined && first !== view) goStaff(first);
  }, [me?.role, allowed, first, view]);
  useEffect(() => {
    if (toast === null) return;
    const id = setTimeout(() => staff.set({ toast: null }), 5000);
    return () => clearTimeout(id);
  }, [toast]);
  if (port === null || me === null) return null;
  // A tablet has one screen, and nothing around it.
  if (me.role === "kiosk")
    return (
      <FormatProvider zone={port.zone()} currency={port.currency()}>
        <Suspense fallback={<Loading />}>
          <Kiosk port={port} />
        </Suspense>
      </FormatProvider>
    );
  const Screen = allowed ? STAFF_SCREENS[view] : undefined;
  return (
    <FormatProvider zone={port.zone()} currency={port.currency()}>
      <Frame me={me}>
        {Screen !== undefined ? (
          <Suspense fallback={<Loading />}>
            <Screen port={port} rest={rest} />
          </Suspense>
        ) : (
          <Page title={t("app.name")}>
            <Nothing title={t(me.role === null ? "staff.noRole" : "staff.notBuilt")}>{t(me.role === null ? "staff.noRoleSub" : "staff.notBuiltSub")}</Nothing>
          </Page>
        )}
        <div role="status" aria-live="polite">
          {toast !== null ? <div className="toast">{toast}</div> : null}
        </div>
      </Frame>
    </FormatProvider>
  );
}
