/**
 * THE MEMBER SIDE'S OWN CONTROLS, which a header places and never changes: the menu, the place on show, the language and the
 * account. The page's own header draws the same ones.
 *
 * Where the page itself shows a control elsewhere, the host is off and says so to the kit: a phone's menu is the bar at its
 * foot, its language is in the footer or the account, and one location needs no picker.
 */
import { HOST_OFF } from "@adminiumjs/skin-kit/react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { hrefOf } from "../app/address.ts";
import { ACTIVE, MEMBER_MENU, PLAIN, VISITOR_MENU, type MenuItem } from "../app/menus.ts";
import { Avatar, Btn, Go, Icon } from "../components/ui.tsx";
import { useI18n } from "../i18n/index.tsx";
import { LANGUAGES, matchLanguage, NATIVE, setLanguage, SHORT, type Language } from "../i18n/locale.ts";
import { app, go, pickPlace, signOut, useApp } from "../state/app.ts";
import type { HostId } from "./props.ts";

/** A button and the small panel it opens; Escape and a press beside it close it. */
function Pop({ button, panel, className = "m-pop" }: { button: (open: boolean, toggle: () => void) => ReactNode; panel: (close: () => void) => ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: KeyboardEvent | MouseEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(ref.current?.contains(e.target as Node) ?? false)) setOpen(false);
      if (e instanceof KeyboardEvent && e.key === "Escape") ref.current?.querySelector("button")?.focus();
    };
    document.addEventListener("keydown", away);
    document.addEventListener("mousedown", away);
    return () => {
      document.removeEventListener("keydown", away);
      document.removeEventListener("mousedown", away);
    };
  }, [open]);
  return (
    <div ref={ref} className={className}>
      {button(open, () => setOpen((o) => !o))}
      {open ? panel(() => setOpen(false)) : null}
    </div>
  );
}

export function chooseLanguage(language: Language): void {
  void setLanguage(language, true);
  const { port, me } = app.get();
  // Their e-mails follow the language they read in; a failure changes nothing on the page.
  if (port !== null && me !== null) void port.saveLanguage(language).catch(() => undefined);
}

function LanguageButton() {
  const { t, locale } = useI18n();
  const now = matchLanguage(locale) ?? "en-US";
  return (
    <Pop
      button={(open, toggle) => (
        <button type="button" className="btn btn-q btn-sm" aria-expanded={open} aria-label={t("shell.language", { name: NATIVE[now] })} onClick={toggle}>
          <Icon name="globe" />
          <span>{SHORT[now]}</span>
        </button>
      )}
      panel={(close) => (
        <div className="dlg m-menu" role="group" aria-label={t("shell.languages")}>
          {LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              className="m-item"
              lang={l}
              dir={l === "ar-EG" ? "rtl" : "ltr"}
              aria-current={l === now ? "true" : undefined}
              onClick={() => {
                chooseLanguage(l);
                close();
              }}
            >
              {l === now ? <Icon name="check" /> : <span style={{ width: 16 }} />}
              {NATIVE[l]}
            </button>
          ))}
        </div>
      )}
    />
  );
}

function PlacePicker() {
  const { t } = useI18n();
  const { house, place } = useApp((s) => s);
  const places = house?.locations ?? [];
  const here = places.find((l) => l.id === place);
  if (here === undefined || places.length < 2) return null;
  return (
    <Pop
      button={(open, toggle) => (
        <button type="button" className="btn btn-sm btn-q" style={{ color: "var(--fg)" }} aria-expanded={open} aria-label={t("shell.place", { name: here.name })} onClick={toggle}>
          <Icon name="map-pin" size={15} />
          <span>{here.name}</span>
          <Icon name="chevron-down" size={15} />
        </button>
      )}
      panel={(close) => (
        <div className="dlg m-menu" role="group" aria-label={t("shell.places")}>
          {places.map((l) => (
            <button
              key={l.id}
              type="button"
              className="m-item"
              aria-current={l.id === place ? "true" : undefined}
              onClick={() => {
                pickPlace(l.id);
                close();
              }}
            >
              {l.id === place ? <Icon name="check" /> : <span style={{ width: 16 }} />}
              {l.name}
            </button>
          ))}
        </div>
      )}
    />
  );
}

function AccountMenu({ name, email }: { name: string; email: string | null }) {
  const { t } = useI18n();
  return (
    <Pop
      button={(open, toggle) => (
        <button type="button" className="m-avatar" aria-expanded={open} aria-label={t("shell.account", { name })} onClick={toggle}>
          <Avatar name={name} size={34} />
        </button>
      )}
      panel={(close) => (
        <div className="dlg m-menu" role="group" aria-label={t("nav.account")}>
          <div className="row" style={{ padding: 8 }}>
            <Avatar name={name} size={34} />
            <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <b>{name}</b>
              {email !== null ? <span className="tiny" style={{ display: "block" }}>{email}</span> : null}
            </span>
          </div>
          <div className="sep" />
          <button type="button" className="m-item" onClick={() => { close(); go("account"); }}>
            <Icon name="user-round" size={17} />
            {t("nav.account")}
          </button>
          <button type="button" className="m-item" onClick={() => { close(); void signOut(false); }}>
            <Icon name="log-out" size={17} />
            {t("shell.signOut")}
          </button>
          <button type="button" className="m-item" onClick={() => { close(); void signOut(true); }}>
            <Icon name="smartphone" size={17} />
            {t("shell.signOutEverywhere")}
          </button>
        </div>
      )}
    />
  );
}

/** From this width the menu and the language are in the header. */
const WIDE = "(min-width: 768px)";
const media = () => (typeof matchMedia === "function" ? matchMedia(WIDE) : null);
const isWide = () => media()?.matches ?? true;
const onWidth = (tell: () => void) => {
  const m = media();
  m?.addEventListener?.("change", tell);
  return () => m?.removeEventListener?.("change", tell);
};

/** The menu for whoever is here, with the item of the screen on show. */
export function useMenu(): (MenuItem & { on: boolean })[] {
  const { me, view } = useApp((s) => s);
  const active = ACTIVE[view][me === null ? "visitor" : "member"];
  return (me === null ? VISITOR_MENU : MEMBER_MENU).map((i) => ({ ...i, on: i.view === active }));
}
export function Nav() {
  const { t } = useI18n();
  const plain = PLAIN.has(useApp((s) => s.view));
  const items = useMenu();
  if (plain) return null;
  return (
    <nav className="m-nav" aria-label={t("shell.main")}>
      {items.map((i) => (
        <Go key={i.view} href={hrefOf(i.view)} onGo={() => go(i.view)} aria-current={i.on ? "page" : undefined}>
          <Icon name={i.icon} size={17} />
          {t(i.label)}
        </Go>
      ))}
    </nav>
  );
}
function Account() {
  const { t } = useI18n();
  const me = useApp((s) => s.me);
  return me === null ? <Btn small onClick={() => go("signin")}>{t("nav.signIn")}</Btn> : <AccountMenu name={me.name} email={me.email} />;
}
/** The right end of the page's own header. */
export function Tools() {
  const plain = PLAIN.has(useApp((s) => s.view));
  if (plain) return <LanguageButton />;
  return (
    <>
      <PlacePicker />
      <div className="m-lang-head">
        <LanguageButton />
      </div>
      <Account />
    </>
  );
}

/** Drawn again when the window crosses the width at which the menu moves. */
export const useWide = (): boolean => useSyncExternalStore(onWidth, isWide, () => true);

/** The controls as a skin places them, read each time a screen is drawn. */
export function hostsOf(): Readonly<Record<HostId, () => ReactNode | typeof HOST_OFF>> {
  const { view, house, place } = app.get();
  const plain = PLAIN.has(view);
  const wide = isWide();
  const places = house?.locations ?? [];
  return {
    nav: () => (plain || !wide ? HOST_OFF : <Nav />),
    place: () => (plain || places.length < 2 || !places.some((l) => l.id === place) ? HOST_OFF : <PlacePicker />),
    language: () => (plain || wide ? <LanguageButton /> : HOST_OFF),
    account: () => (plain ? HOST_OFF : <Account />),
  };
}
