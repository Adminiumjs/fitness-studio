/**
 * The demo build's page, for the website's demo card: the member's pages and the staff screens over one made-up studio
 * held in this page, with no server anywhere. The card outside the frame says who is looking (`bridge.ts`); above the
 * screens stand only the lines that tell what the waiting list just did.
 *
 * Demo build only.
 */
import { useEffect, type ReactNode } from "react";

import { MemberApp } from "../app/MemberApp.tsx";
import { setBase } from "../app/address.ts";
import { StaffApp } from "../app/StaffApp.tsx";
import { IconBtn, Note } from "../components/ui.tsx";
import studio from "../data/studio.json" with { type: "json" };
import { SAMPLE_ZONE } from "../data/sample.ts";
import { firstOf } from "../data/port.ts";
import { formatFor } from "../i18n/format.ts";
import { fill, richly, useI18n } from "../i18n/index.tsx";
import { browserLanguages, keptLanguage, pickLanguage, setLanguage } from "../i18n/locale.ts";
import { useApp } from "../state/app.ts";
import { useStaff } from "../staff/state.ts";
import { attachBridge } from "./bridge.ts";
import { setTheme, stage, startOver, withoutCamera, useStage } from "./stage.ts";
import { demoWord } from "./words.ts";
import type { MovedUp } from "./world.ts";

function Line({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const { t, dir, locale } = useI18n();
  const theme = useApp((s) => s.theme);
  return (
    <div className="fs" data-theme={theme} dir={dir} lang={locale} style={{ padding: "12px 16px" }}>
      <Note tone="t-pos" icon="circle-check" live>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <div className="grow">{children}</div>
          <IconBtn icon="x" small label={t("common.close")} onClick={onClose} />
        </div>
      </Note>
    </div>
  );
}

/** What a member reads the moment the list books them, and what the desk sees of it. */
function Told({ m, side }: { m: MovedUp; side: "member" | "staff" }) {
  const { locale } = useI18n();
  const f = formatFor(locale, SAMPLE_ZONE, studio.studio.currency);
  const values = { title: m.title, when: f.when(m.startsAt), spot: m.spot ?? "", pack: m.uses ?? "", left: String(m.left ?? ""), by: <bdi>{m.by}</bdi>, name: <bdi>{m.name}</bdi> };
  if (side === "member") return <Line onClose={() => stage.set({ told: null })}>{richly(demoWord(locale, "demo.told"), { ...values, title: <bdi>{m.title}</bdi>, pack: <bdi>{m.uses}</bdi> })}</Line>;
  return (
    <Line onClose={() => stage.set({ filled: null })}>
      {richly(demoWord(locale, m.left === null ? "demo.filledPlain" : "demo.filled"), { ...values, pack: <bdi>{m.uses}</bdi> })}
      {m.spared ? <> {richly(demoWord(locale, "demo.spared"), { by: <bdi>{firstOf(m.by)}</bdi> })}</> : null}
    </Line>
  );
}

export function DemoRoot() {
  const { locale } = useI18n();
  const { side, turn, told, filled } = useStage((s) => s);
  const theme = useApp((s) => s.theme);
  const { view: memberView, me } = useApp((s) => s);
  const { view: staffView, rest } = useStaff((s) => s);
  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
  }, [theme]);
  const line =
    side === "member" ? (told !== null && memberView === "classes" && me?.id === told.person ? told : null) : filled !== null && staffView === "session" && rest === filled.session ? filled : null;
  return (
    <>
      {/* Opened by itself, with no card beside it, the page says what it is. */}
      {window.parent === window ? <p className="fs tiny" lang={locale} data-theme={theme} style={{ padding: "8px 16px" }}>{fill(demoWord(locale, "demo.note"), { studio: studio.studio.name })}</p> : null}
      {line === null ? null : <Told m={line} side={side} />}
      {side === "member" ? <MemberApp key={`m${String(turn)}`} /> : <StaffApp key={`s${String(turn)}`} />}
    </>
  );
}

/** Nothing leaves the page: a link no screen took care of (an address, the provider's, another site's) is not followed. */
function keepLinksHere(): void {
  window.addEventListener("click", (event) => {
    const link = (event.target as Element | null)?.closest?.("a[href]");
    if (link === null || link === undefined || event.defaultPrevented || link.hasAttribute("download") || link.getAttribute("href")!.startsWith("#")) return;
    event.preventDefault();
  });
}

export async function startDemo(theme: "light" | "dark"): Promise<void> {
  setBase(import.meta.env.BASE_URL);
  keepLinksHere();
  withoutCamera();
  setTheme(theme);
  await setLanguage(pickLanguage(keptLanguage(), ...browserLanguages()));
  await startOver();
  attachBridge();
}
