/**
 * The member side's frame: the studio's name, the menu (in the header on a wide screen, a bar at the foot of a phone), the
 * place on show, the language, the account, whom a guardian is booking for, and the footer every page ends with.
 *
 * The footer always carries "Cancel a contract": whoever has one must find the way out of it on every page, signed in or
 * not. The other legal pages are linked once the studio has written them.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import { hrefOf } from "../app/address.ts";
import { ACTIVE, MEMBER_MENU, PLAIN, VISITOR_MENU } from "../app/menus.ts";
import { firstOf, type LegalKind } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { LANGUAGES, matchLanguage, NATIVE, setLanguage, SHORT, type Language } from "../i18n/locale.ts";
import type { MessageKey } from "../i18n/en.ts";
import { app, go, pickPlace, signOut, useApp } from "../state/app.ts";
import { Avatar, Btn, Go, Icon } from "./ui.tsx";

export const LEGAL_LABEL: Record<LegalKind, MessageKey> = { notice: "legal.notice", privacy: "legal.privacy", terms: "legal.terms", withdrawal: "legal.withdrawal", accessibility: "legal.accessibility" };
const BEFORE: readonly LegalKind[] = ["notice", "privacy", "terms", "withdrawal"];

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

export function LanguageButton() {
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

export function Brand() {
  const { t } = useI18n();
  const studio = useApp((s) => s.studio);
  if (studio === null) return null;
  return (
    <Go href={hrefOf("timetable")} onGo={() => go("timetable")} className="m-brand" aria-label={t("shell.home", { studio: studio.name })}>
      <span className="logo" aria-hidden="true">
        {studio.logo !== null ? <img src={studio.logo} alt="" /> : <Icon name="sun" size={18} />}
      </span>
      <span dir="auto">{studio.name}</span>
    </Go>
  );
}

function Footer() {
  const { t, locale } = useI18n();
  const { studio, house, legal, me, view } = useApp((s) => s);
  const page = (kind: LegalKind) =>
    legal[kind] === undefined ? null : (
      <Go key={kind} href={hrefOf("legal", kind)} onGo={() => go("legal", kind)}>
        {t(LEGAL_LABEL[kind])}
      </Go>
    );
  return (
    <footer className="m-foot" data-slot="footer">
      <div className="m-foot-places">
        {(house?.locations ?? []).map((l) => (
          <span key={l.id}>
            <b>{l.name}</b>
            {l.address !== null ? ` · ${l.address}` : null}
          </span>
        ))}
        {studio?.email != null ? <a href={`mailto:${studio.email}`}>{studio.email}</a> : null}
      </div>
      <nav className="legal" aria-label={t("legal.band")}>
        {BEFORE.map(page)}
        <Go href={hrefOf("cancel")} onGo={() => go("cancel")} data-cancel-link="">
          {t("legal.cancel")}
        </Go>
        {/* The fourteen days are the law's in every profile but one; the way out is on every page there. */}
        {studio !== null && studio.profile !== "us" ? (
          <Go href={hrefOf("withdraw")} onGo={() => go("withdraw")} data-withdraw-link="">
            {t("withdraw.title")}
          </Go>
        ) : null}
        {page("accessibility")}
        <Go href={hrefOf("help")} onGo={() => go("help")}>
          {t("help.title")}
        </Go>
      </nav>
      {/* A phone's header has no room for the language: a member finds it in Account, a visitor here. */}
      {me === null && !PLAIN.has(view) ? (
        <label className="row m-lang-foot">
          <Icon name="globe" />
          <span className="lbl">{t("shell.languages")}</span>
          <select className="in" value={matchLanguage(locale) ?? "en-US"} onChange={(e) => chooseLanguage(e.target.value as Language)}>
            {LANGUAGES.map((l) => (
              <option key={l} value={l} lang={l}>
                {NATIVE[l]}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </footer>
  );
}

/** Whom a guardian is booking for: themselves, or a child who has no sign-in of their own or shares it. */
function ForWhom() {
  const { t } = useI18n();
  const { me, forId } = useApp((s) => s);
  if (me === null || me.children.length === 0) return null;
  const all = [{ id: null as string | null, name: me.name, label: t("shell.me") }, ...me.children.map((c) => ({ id: c.id as string | null, name: c.name, label: firstOf(c.name) }))];
  return (
    <div className="m-for" role="group" aria-label={t("shell.bookingFor")}>
      {all.map((p) => (
        <button key={p.id ?? "me"} type="button" className="btn btn-sm" aria-pressed={p.id === forId} onClick={() => app.set({ forId: p.id })}>
          <Avatar name={p.name} size={22} />
          <span>{p.label}</span>
        </button>
      ))}
    </div>
  );
}

const SWITCHED: ReadonlySet<string> = new Set(["timetable", "types", "type", "classes", "pass"]);

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { me, view, studio } = useApp((s) => s);
  const plain = PLAIN.has(view);
  const menu = me === null ? VISITOR_MENU : MEMBER_MENU;
  const active = ACTIVE[view][me === null ? "visitor" : "member"];
  const items = menu.map((i) => ({ ...i, on: i.view === active }));
  const main = useRef<HTMLElement>(null);
  const shown = useRef(view);
  // A new screen is read from its start: the keyboard goes to it, not to the menu it was opened from.
  useEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    main.current?.focus({ preventScroll: true });
  }, [view]);
  return (
    <>
      <a className="btn btn-sm skip" href="#main">
        {t("shell.skip")}
      </a>
      <header className="m-head" data-slot="header" data-visitor={me === null}>
        <Brand />
        {plain ? null : (
          <nav className="m-nav" aria-label={t("shell.main")}>
            {items.map((i) => (
              <Go key={i.view} href={hrefOf(i.view)} onGo={() => go(i.view)} aria-current={i.on ? "page" : undefined}>
                <Icon name={i.icon} size={17} />
                {t(i.label)}
              </Go>
            ))}
          </nav>
        )}
        <span style={{ flex: 1 }} />
        {plain ? <LanguageButton /> : (
          <>
            <PlacePicker />
            <div className="m-lang-head">
              <LanguageButton />
            </div>
            {me === null ? (
              <Btn small onClick={() => go("signin")}>
                {t("nav.signIn")}
              </Btn>
            ) : (
              <AccountMenu name={me.name} email={me.email} />
            )}
          </>
        )}
      </header>
      {!plain && SWITCHED.has(view) ? <ForWhom /> : null}
      {studio?.announcement != null && !plain ? (
        <div className="m-ann" data-slot="announcement" role="note">
          <Icon name="megaphone" size={15} />
          <span dir="auto">{studio.announcement}</span>
        </div>
      ) : null}
      <main id="main" ref={main} className="m-main" tabIndex={-1}>
        {children}
      </main>
      <Footer />
      {plain ? null : (
        <nav className="m-tabs" aria-label={t("shell.main")}>
          {items.map((i) => (
            <Go key={i.view} href={hrefOf(i.view)} onGo={() => go(i.view)} aria-current={i.on ? "page" : undefined}>
              <Icon name={i.icon} size={20} />
              {t(i.label)}
            </Go>
          ))}
        </nav>
      )}
    </>
  );
}
