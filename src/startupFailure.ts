/** A start that failed, said in place of the app with plain DOM, since React may be what failed. */
import { translator } from "./i18n/index.tsx";
import { languageStore } from "./i18n/locale.ts";
import type { MessageKey } from "./i18n/en.ts";

export function showStartupFailure(mount: HTMLElement, what: MessageKey, code: string | null = null): void {
  const t = translator(languageStore.get().language);
  const make = (tag: string, className: string, text = "") => {
    const el = document.createElement(tag);
    el.className = className;
    el.textContent = text;
    return el;
  };
  const root = make("div", "fs member");
  const main = make("main", "m-main");
  const box = make("div", "narrow col");
  box.setAttribute("role", "alert");
  box.append(make("h1", "h1", t(what)), make("p", "sub", t(`${what}Sub` as MessageKey)));
  if (code !== null) box.append(make("p", "tiny m", code));
  main.append(box);
  root.append(main);
  mount.replaceChildren(root);
}
