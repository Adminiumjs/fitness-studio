/**
 * The staff side's frame, and `Page`: each screen's header (its title, a line under it, the location picker, its actions)
 * and its dense main area. An instructor's pages span their locations and carry no picker.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import "./staff.css";

import { STAFF_SCREENS } from "../app/staffScreens.ts";
import { Avatar, Icon, IconBtn } from "../components/ui.tsx";
import { useI18n } from "../i18n/index.tsx";
import { ROLE_MENU, underOf } from "./nav.ts";
import type { StaffMe } from "./port.ts";
import { goStaff, staff, useStaff } from "./state.ts";

export function Frame({ me, children }: { me: StaffMe; children: ReactNode }) {
  const { t, locale, dir } = useI18n();
  const { studio, view, embedded, theme, menuOpen } = useStaff((s) => s);
  const items = me.role === null ? [] : ROLE_MENU[me.role].filter((i) => STAFF_SCREENS[i.view] !== undefined);
  return (
    <div className="fs staff" data-side="staff" data-role={me.role ?? undefined} data-theme={theme} data-embedded={embedded} dir={dir} lang={locale}>
      <aside id="staff-menu" className="s-aside" aria-label={t("staff.menu")} data-open={menuOpen}>
        <div className="s-brand">
          <span className="logo" aria-hidden="true">
            <Icon name="sun" size={17} />
          </span>
          <span className="s-who">
            <b>{studio}</b>
            <span className="tiny">{t("app.name")}</span>
          </span>
        </div>
        <nav className="s-nav">
          {items.map((i) => (
            <a
              key={i.view}
              className="s-item"
              href={`#${i.view}`}
              title={t(i.label)}
              aria-label={t(i.label)}
              aria-current={i.view === underOf(me.role, view) ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                goStaff(i.view);
              }}
            >
              <Icon name={i.icon} size={17} />
              <span>{t(i.label)}</span>
            </a>
          ))}
        </nav>
        <div className="s-me">
          <Avatar name={me.name} size={30} />
          <span className="s-who">
            <b>{me.name}</b>
            {me.role !== null ? <span className="tiny">{t(`staff.role.${me.role}`)}</span> : null}
          </span>
        </div>
      </aside>
      <div className="s-body">
        {me.secondFactorNeeded ? (
          <div className="note t-warn" role="alert" style={{ margin: 16 }}>
            <Icon name="shield-check" size={17} />
            <div>
              {t("staff.secondFactor")}{" "}
              <a href="/account/security" target="_top">
                {t("staff.secondFactorDo")}
              </a>
            </div>
          </div>
        ) : null}
        {children}
        {me.role === "instructor" ? (
          <nav className="s-tabs" aria-label={t("staff.menu")}>
            {items.map((i) => (
              <a key={i.view} href={`#${i.view}`} aria-current={i.view === underOf(me.role, view) ? "page" : undefined} onClick={(e) => { e.preventDefault(); goStaff(i.view); }}>
                <Icon name={i.icon} size={20} />
                {t(i.label)}
              </a>
            ))}
          </nav>
        ) : null}
      </div>
    </div>
  );
}

function PlacePicker() {
  const { t } = useI18n();
  const { places, place } = useStaff((s) => s);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: KeyboardEvent | MouseEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(ref.current?.contains(e.target as Node) ?? false)) setOpen(false);
    };
    document.addEventListener("keydown", away);
    document.addEventListener("mousedown", away);
    return () => {
      document.removeEventListener("keydown", away);
      document.removeEventListener("mousedown", away);
    };
  }, [open]);
  if (places.length === 0) return null;
  const all = places.length > 1 ? [{ id: null as string | null, name: t("staff.allPlaces") }, ...places] : places;
  const shown = all.find((p) => p.id === place)?.name ?? places[0]!.name;
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button type="button" className="btn btn-sm" aria-expanded={open} disabled={all.length === 1} onClick={() => setOpen(!open)}>
        <Icon name="map-pin" size={15} />
        <span>{t("staff.place", { name: shown })}</span>
        <Icon name="chevron-down" size={15} />
      </button>
      {open ? (
        <div className="dlg" role="group" aria-label={t("staff.allPlaces")} style={{ position: "absolute", insetInlineStart: 0, top: "calc(100% + 6px)", zIndex: 30, minWidth: 220, padding: 6 }}>
          {all.map((p) => (
            <button key={p.id ?? "all"} type="button" className="s-item" style={{ width: "100%", border: "none", background: "transparent", cursor: "pointer" }} aria-current={p.id === place ? "true" : undefined} onClick={() => { staff.set({ place: p.id }); setOpen(false); }}>
              {p.name}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** The page somebody lands on takes no focus; the ones they go on to do, where the button they pressed is gone. */
let landed: string | null = null;
export function Page({ title, sub, actions, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const { t } = useI18n();
  const { menuOpen, port, view, rest } = useStaff((s) => s);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const here = `${view}/${rest ?? ""}`;
    if (landed !== null && landed !== here && document.activeElement === document.body) head.current?.focus();
    landed = here;
  }, [view, rest]);
  return (
    <>
      <header className="s-head">
        <span className="s-menu">
          <IconBtn icon="menu" label={t("staff.menu")} aria-expanded={menuOpen} aria-controls="staff-menu" onClick={() => staff.set({ menuOpen: !menuOpen })} />
        </span>
        <div style={{ minWidth: 0 }}>
          <h1 className="h2" ref={head} tabIndex={-1}>{title}</h1>
          {sub !== undefined ? <div className="tiny" style={{ marginTop: 2 }}>{sub}</div> : null}
        </div>
        {port?.me().role === "instructor" ? null : <PlacePicker />}
        <span style={{ flex: 1 }} />
        {actions}
      </header>
      <main id="main" className="s-main dense" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}
