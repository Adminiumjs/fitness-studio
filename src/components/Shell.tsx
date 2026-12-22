/**
 * The member side's frame: the studio's name, the menu (in the header on a wide screen, a bar at the foot of a phone), the
 * place on show, the language, the account, whom a guardian is booking for, and the footer every page ends with.
 *
 * The footer always carries "Cancel a contract": whoever has one must find the way out of it on every page, signed in or
 * not. The other legal pages are linked once the studio has written them.
 */
import { useEffect, useRef, type ReactNode } from "react";

import { hrefOf } from "../app/address.ts";
import { PLAIN } from "../app/menus.ts";
import { firstOf, type LegalKind, type Studio } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import { LANGUAGES, matchLanguage, NATIVE, type Language } from "../i18n/locale.ts";
import type { MessageKey } from "../i18n/en.ts";
import { chooseLanguage, useMenu } from "../skin/hosts.tsx";
import { isOwnScreen, Slot } from "../skin/kit.tsx";
import { app, go, useApp } from "../state/app.ts";
import { Avatar, Go, Icon } from "./ui.tsx";

export const LEGAL_LABEL: Record<LegalKind, MessageKey> = { notice: "legal.notice", privacy: "legal.privacy", terms: "legal.terms", withdrawal: "legal.withdrawal", accessibility: "legal.accessibility" };
const BEFORE: readonly LegalKind[] = ["notice", "privacy", "terms", "withdrawal"];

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
    <footer className="m-foot">
      <div className="m-wear">
        <Slot id="footer" props={{ brand: brandOf(studio), places: (house?.locations ?? []).map((l) => ({ name: l.name, address: l.address })), email: studio?.email != null ? `mailto:${studio.email}` : null, emailText: studio?.email ?? "" }} />
      </div>
      {/* The page's own, under every look and every skin: whoever has a contract must find the way out of it. */}
      <nav className="legal" data-kit-band="" aria-label={t("legal.band")}>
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

const brandOf = (studio: Studio | null) => ({ name: studio?.name ?? "", logo: studio?.logo != null ? { url: studio.logo, alt: "" } : null });

export function Shell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { me, view, studio } = useApp((s) => s);
  const items = useMenu();
  const plain = PLAIN.has(view);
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
      <header className="m-top m-wear" data-visitor={me === null}>
        <Slot id="header" props={{ brand: brandOf(studio) }} />
      </header>
      {!plain && SWITCHED.has(view) ? <ForWhom /> : null}
      {studio?.announcement != null && !plain ? (
        <div className="m-wear">
          <Slot id="announcement" props={{ text: studio.announcement }} />
        </div>
      ) : null}
      <main id="main" ref={main} className="m-main" tabIndex={-1} {...(isOwnScreen(view) ? { "data-kit-rules-main": "" } : {})}>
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
