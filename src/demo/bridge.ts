/**
 * The demo card's bridge (`adminium:demo:*`, protocol 1, the kit's contract): the website's card says what to show, the
 * page shows it (`stage.ts`) and says what it shows. It listens to its parent window alone, on this page's own origin, and
 * never posts to `*`. What the card asks is done one after the other.
 *
 * Demo build only.
 */
import { DEMO_MESSAGE_PREFIX, isDemoMessage, type DemoMessage } from "@adminiumjs/app-kit/demo";

import { browserLanguages, languageStore, pickLanguage, setLanguage } from "../i18n/locale.ts";
import { app } from "../state/app.ts";
import { staff } from "../staff/state.ts";
import { APP_KEY } from "../surface-nav.ts";
import type { ScreenId } from "./card.ts";
import { clockLabel, later, move, moveTo, setTheme, show, shownPlace, shownScreen, stage, startOver, themeNow } from "./stage.ts";

const SCREENS: ReadonlySet<string> = new Set<ScreenId>(["lena", "jana", "desk", "kiosk", "anna", "today"]);

function post(message: DemoMessage): void {
  if (window.parent !== window) window.parent.postMessage(message, window.location.origin);
}

let queued = false;
let last = "";
function report(): void {
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    const message: DemoMessage = {
      type: `${DEMO_MESSAGE_PREFIX}state` as "adminium:demo:state", dv: 1, screen: shownScreen(), persona: null, mode: shownPlace(), online: true, toggles: {},
      locale: languageStore.get().language, theme: themeNow(), clockLabel: clockLabel(), overlay: document.querySelector('[role="dialog"], [role="alertdialog"]') !== null,
    };
    const text = JSON.stringify(message);
    if (text === last) return;
    last = text;
    post(message);
  });
}

export async function answer(message: DemoMessage): Promise<void> {
  switch (message.type) {
    case "adminium:demo:init":
    case "adminium:demo:set":
      if (message.theme !== undefined) setTheme(message.theme);
      if (message.locale !== undefined) await setLanguage(pickLanguage(message.locale, ...browserLanguages()));
      if (message.mode !== undefined && message.mode !== shownPlace()) await moveTo(message.mode);
      if (message.type === "adminium:demo:init" && message.screen !== undefined && SCREENS.has(message.screen)) await show(message.screen as ScreenId);
      break;
    case "adminium:demo:go":
      if (SCREENS.has(message.screen)) await show(message.screen as ScreenId);
      break;
    case "adminium:demo:do":
      await move(message.shortcut);
      break;
    case "adminium:demo:clock":
      if (message.advance === "later") await later();
      break;
    case "adminium:demo:reset":
      await startOver();
      break;
    default:
      return;
  }
  // The card asked and is answered, even when nothing on the page is different.
  last = "";
  report();
}

/**
 * Whoever works the card by keyboard stays on it: a screen that opens takes the keyboard to its heading, which is right
 * for its own menu and wrong for a button outside the frame. A sheet keeps it, and so does anything done in the page.
 */
let asked: HTMLElement | null = null;
function keepPlace(): void {
  window.addEventListener("focusin", (event) => {
    const to = event.target as Element;
    if (asked !== null && to.matches("main, h1, h2")) asked.focus({ preventScroll: true });
  });
  for (const kind of ["pointerdown", "keydown"]) window.addEventListener(kind, () => { asked = null; }, true);
}
function onCard(): HTMLElement | null {
  const at = window.parent.document.activeElement;
  return at === null || at === window.frameElement || at === window.parent.document.body ? null : (at as HTMLElement);
}

let line: Promise<void> = Promise.resolve();
export function attachBridge(): void {
  window.addEventListener("message", (event: MessageEvent) => {
    if (event.source !== window.parent || event.origin !== window.location.origin || !isDemoMessage(event.data)) return;
    const message = event.data;
    asked = onCard();
    line = line.then(() => answer(message)).catch((error: unknown) => console.error(error));
  });
  keepPlace();
  for (const store of [app, staff, stage, languageStore]) store.subscribe(report);
  new MutationObserver(report).observe(document.body, { childList: true, subtree: true });
  post({ type: `${DEMO_MESSAGE_PREFIX}hello` as "adminium:demo:hello", dv: 1, appKey: APP_KEY });
}
