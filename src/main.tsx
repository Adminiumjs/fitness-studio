/**
 * The start: one side a build (`surface.ts`), each behind its own import inside a branch that folds when the app is built,
 * so a page carries its side alone and the sample studio is in the sample build only.
 */
import { StrictMode, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { attachUrlSync, type SurfaceNavEntry, type SurfaceParamEntry } from "@adminiumjs/app-kit/url";
import { connectToHost } from "@adminiumjs/app-kit/embed";
import { linkFromFragment } from "@adminiumjs/public-client";

import "./styles/tempo.css";
import "./styles/parts.css";
import "./styles/looks.css";

import type { MemberPort } from "./data/port.ts";
import { LanguageRoot } from "./i18n/index.tsx";
import { browserLanguages, keptLanguage, pickLanguage, setLanguage } from "./i18n/locale.ts";
import { setServedWords } from "./i18n/served.ts";
import { showStartupFailure } from "./startupFailure.ts";
import { CONNECTED, DEMO, HOSTED, SAMPLE, SURFACE_SIDE } from "./surface.ts";
import { APP_KEY, SURFACE_NAV, SURFACE_PARAMS, type StaffView } from "./surface-nav.ts";

const container = document.getElementById("root");
if (container === null) throw new Error("Missing #root: check index.html");
const mount: HTMLElement = container;
const render = (node: ReactElement) =>
  createRoot(mount).render(
    <StrictMode>
      <LanguageRoot>{node}</LanguageRoot>
    </StrictMode>,
  );
const dark = () => typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;

/** Adminium's address and key, asked at this page's own mount; null after saying why there is none. */
async function livePort(): Promise<MemberPort | null> {
  const { memberConfig } = await import("./publicConfig.ts");
  const config = await memberConfig((doc) => setServedWords(doc, "customer"));
  if (config === null || config === "closed") {
    showStartupFailure(mount, config === null ? "startup.noConfig" : "startup.closed");
    return null;
  }
  const [{ createPublicClient }, { rawCalls }, { liveSource }, { keptSession }] = await Promise.all([import("@adminiumjs/public-client"), import("./data/raw.ts"), import("./data/live.ts"), import("./data/kept-session.ts")]);
  // Somebody who manages the studio's payments and walks its checkout in test mode: known by their own sign-in and this token.
  const rehearsal = (config as { rehearsal?: { csrfToken?: string } }).rehearsal?.csrfToken;
  const client = createPublicClient({ baseUrl: config.baseUrl, publishableKey: config.publishableKey, humanCheck: { claim: true }, ...keptSession(config.publishableKey), ...(rehearsal === undefined ? {} : { csrfToken: rehearsal }) });
  if (client === null) {
    showStartupFailure(mount, "startup.noConfig");
    return null;
  }
  const served = await client.config();
  // The studio's own skin, when it has one: within the kit's time or not at all, before the first screen is drawn. An open
  // tab asks again when it is looked at: a skin taken away drops at once.
  if (config.skin !== undefined) {
    const { SKIN } = await import("./skin/kit.tsx");
    await SKIN.boot(config.skin, async () => {
      const again = await memberConfig();
      return again === null || again === "closed" ? null : (again.skin ?? null);
    });
  }
  // Whoever chose to stay signed in on this device is, before the first screen asks who is here.
  await client.resume().catch(() => false);
  return liveSource(client, rawCalls({ baseUrl: config.baseUrl, publishableKey: config.publishableKey, client, ...(rehearsal === undefined ? {} : { csrfToken: rehearsal }) }), { zone: served.timezone, currency: served.currency, offsetMs: served.now === undefined ? 0 : Date.parse(served.now) - Date.now() });
}

async function bootMember(): Promise<void> {
  await import("./styles/member.css");
  let port: MemberPort | null;
  if (SAMPLE) {
    const { openSample, wearSample } = await import("./dev/open-sample.ts");
    const ask = new URLSearchParams(location.search);
    port = openSample(ask);
    const folder = ask.get("wear");
    if (folder !== null) await wearSample(folder);
  } else port = await livePort();
  if (port === null) return;
  const [{ app, go, keptPlace, refresh }, { MEMBER_NAV, MEMBER_PARAMS, setBase }, { MemberApp }] = await Promise.all([import("./state/app.ts"), import("./app/address.ts"), import("./app/MemberApp.tsx")]);
  // A sign-in link carries its token after the `#`: taken before the address is kept in step, and wiped from it at once.
  const link = linkFromFragment(location.hash);
  if (link !== null) history.replaceState(null, "", `${location.pathname}${location.search}`);
  app.set({ port, place: keptPlace(), theme: dark() ? "dark" : "light", link: link?.token ?? null });
  let bridge: { navigated: (path: string) => void } | null = null;
  const sync = attachUrlSync({
    nav: MEMBER_NAV, params: MEMBER_PARAMS, side: "customer", bakedBase: import.meta.env.BASE_URL,
    go: (view, rest) => go(view, rest ?? null), current: () => app.get().view, currentRest: () => app.get().rest, onPath: (path) => bridge?.navigated(path),
  });
  setBase(sync.base);
  bridge = await connectToHost(APP_KEY, "customer", sync.path(), { onTheme: (theme) => app.set({ theme }), onPath: (path) => sync.applyPath(path) });
  app.subscribe(sync.reflect);
  await refresh();
  await setLanguage(pickLanguage(keptLanguage(), app.get().me?.language, ...browserLanguages()));
  render(<MemberApp />);
}

async function bootStaff(): Promise<void> {
  const [{ staff, goStaff }, { StaffApp }] = await Promise.all([import("./staff/state.ts"), import("./app/StaffApp.tsx")]);
  let theme: "light" | "dark" = dark() ? "dark" : "light";
  if (SAMPLE) {
    const { openStaffSample } = await import("./dev/open-staff.ts");
    openStaffSample(new URLSearchParams(location.search));
    await setLanguage(pickLanguage(keptLanguage(), ...browserLanguages()));
  } else {
    const [{ loadStaffConfig }, { liveStaff }] = await Promise.all([import("@adminiumjs/app-kit/staff"), import("./staff/live.ts")]);
    const load = () => loadStaffConfig({ hosted: HOSTED, base: import.meta.env.BASE_URL, pathname: location.pathname, onDocument: (doc) => setServedWords(doc, "staff") });
    const config = await load();
    if (config === null) {
      showStartupFailure(mount, "startup.noConfig");
      return;
    }
    if (config.theme === "dark" || config.theme === "light") theme = config.theme;
    staff.set({ port: liveStaff(config, async () => (await load())?.csrfToken ?? null) });
    await setLanguage(pickLanguage(config.locale, keptLanguage(), ...browserLanguages()));
  }
  staff.set({ theme });
  let bridge: { navigated: (path: string) => void; embedded: boolean } | null = null;
  const sync = attachUrlSync<StaffView>({
    nav: SURFACE_NAV.filter((e) => e.side === "staff") as unknown as readonly SurfaceNavEntry<StaffView>[], params: (SURFACE_PARAMS as readonly { side: string }[]).filter((e) => e.side === "staff") as unknown as readonly SurfaceParamEntry<StaffView>[],
    side: "staff", bakedBase: import.meta.env.BASE_URL, go: (view, rest) => goStaff(view, rest ?? null), current: () => staff.get().view, currentRest: () => staff.get().rest, onPath: (path) => bridge?.navigated(path),
  });
  bridge = await connectToHost(APP_KEY, "staff", sync.path(), { onTheme: (next) => staff.set({ theme: next }), onPath: (path) => sync.applyPath(path) });
  staff.set({ embedded: bridge.embedded });
  staff.subscribe(sync.reflect);
  const port = staff.get().port!;
  await (await import("./staff/enter.ts")).enter(port);
  render(<StaffApp />);
}

const failed = (error: unknown) => {
  console.error(error);
  showStartupFailure(mount, "startup.title", typeof (error as { code?: unknown } | null)?.code === "string" ? (error as { code: string }).code : null);
};
async function bootDemo(): Promise<void> {
  await import("./styles/member.css");
  const { DemoRoot, startDemo } = await import("./demo/boot.tsx");
  await startDemo(dark() ? "dark" : "light");
  render(<DemoRoot />);
}

// The sample build holds both sides: `?side=staff` opens the staff side.
if (DEMO) void bootDemo().catch(failed);
else if (SURFACE_SIDE === "staff") void bootStaff().catch(failed);
else if (SAMPLE && new URLSearchParams(location.search).get("side") === "staff") void bootStaff().catch(failed);
else if (HOSTED || CONNECTED || SAMPLE) void bootMember().catch(failed);
