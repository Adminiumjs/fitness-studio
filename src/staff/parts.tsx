/** The parts the staff screens are drawn from, beside the ones both sides share (`components/ui.tsx`): dense cards, tables, tabs, switches. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

import { State } from "../components/States.tsx";
import { Sheet } from "../components/Sheet.tsx";
import { Avatar, Btn, Field, Icon, Mono, Note, type FieldProps, type IconName, type Tone } from "../components/ui.tsx";
import { isBusy } from "../data/port.ts";
import { useI18n } from "../i18n/index.tsx";
import type { StaffView } from "../surface-nav.ts";
import type { StaffDoorId } from "./desk.ts";
import { sayError, type Read } from "./read.ts";
import { goStaff, useStaff } from "./state.ts";

/** A card with its heading and what sits at the heading's end. */
export function Panel({ title, right, children, className, id }: { title?: ReactNode; right?: ReactNode; children?: ReactNode; className?: string; id?: string }) {
  return (
    <section className={`card pad col${className === undefined ? "" : ` ${className}`}`} style={{ minWidth: 0 }} id={id}>
      {title !== undefined ? (
        <div className="row wrap" style={{ gap: 10 }}>
          <h2 className="h3 grow">{title}</h2>
          {right}
        </div>
      ) : null}
      {children}
    </section>
  );
}
export const Kpi = ({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) => (
  <div className="card kpi">
    <span className="tiny">{label}</span>
    <b>{value}</b>
    {sub !== undefined && sub !== null ? <span className="tiny">{sub}</span> : null}
  </div>
);
export const Kpis = ({ children }: { children: ReactNode }) => <div className="s-kpis">{children}</div>;
/** Two columns on a wide screen, one below. */
export const Cols = ({ children, wide = "1.5fr 1fr" }: { children: ReactNode; wide?: string }) => (
  <div className="s-cols" style={{ ["--cols" as string]: wide }}>
    {children}
  </div>
);
export const Stack = ({ children }: { children: ReactNode }) => (
  <div className="col" style={{ gap: 16, minWidth: 0 }}>
    {children}
  </div>
);
export const None = () => {
  const { t } = useI18n();
  return (
    <span className="tiny">
      <span aria-hidden="true">–</span>
      <span className="vh">{t("s.none")}</span>
    </span>
  );
};

export interface Column<R> {
  head: ReactNode;
  cell: (row: R) => ReactNode;
  /** Set as figures: times, amounts, counts. */
  figure?: boolean;
  /** The row's own name: read out with each cell, and the line's head on a phone. */
  main?: boolean;
  /** Left out on a phone. */
  wide?: boolean;
}
/** A table that turns into a card a row on a phone, each figure beside its heading. The roles stay said, since a restyled table loses them. */
export function Table<R>({ columns, rows, rowKey, label }: { columns: Column<R>[]; rows: readonly R[]; rowKey: (row: R) => string; label: string }) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  // Wider than its card, a table is scrolled sideways: by the keyboard too, so it takes the focus then and only then.
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (el === null || typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(() => setScrolls(el.scrollWidth > el.clientWidth + 1));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <div className="s-tbl" ref={box} {...(scrolls ? { tabIndex: 0, role: "group", "aria-label": label } : {})}>
      <table className="tbl" role="table" aria-label={label}>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((c, i) => (
              <th key={i} role="columnheader" scope="col">
                {c.head === "" ? <span className="vh">{t("s.more")}</span> : c.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((r) => (
            <tr key={rowKey(r)} role="row">
              {columns.map((c, i) => {
                const inside = c.cell(r);
                return (
                  <td key={i} role={c.main === true ? "rowheader" : "cell"} data-main={c.main === true ? "" : undefined} data-wide={c.wide === true ? "" : undefined} data-empty={inside === null ? "" : undefined}>
                    {typeof c.head === "string" && c.head !== "" && c.main !== true ? (
                      <span className="s-th" aria-hidden="true">
                        {c.head}
                      </span>
                    ) : null}
                    <span className={c.figure === true ? "m" : undefined}>{inside}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Tabs: one stop for the keyboard, arrows move between them. */
export function Tabs<K extends string>({ tabs, value, onChange, label }: { tabs: { key: K; label: ReactNode }[]; value: K; onChange: (key: K) => void; label: string }) {
  const { dir } = useI18n();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent, i: number) => {
    const step = { ArrowRight: dir === "rtl" ? -1 : 1, ArrowLeft: dir === "rtl" ? 1 : -1 }[e.key];
    const to = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : step === undefined ? null : (i + step + tabs.length) % tabs.length;
    if (to === null) return;
    e.preventDefault();
    onChange(tabs[to]!.key);
    refs.current[to]?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map((tab, i) => (
        <button key={tab.key} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" className="tab" aria-selected={tab.key === value} tabIndex={tab.key === value ? 0 : -1} onClick={() => onChange(tab.key)} onKeyDown={(e) => move(e, i)}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, label, sub, locked = false }: { on: boolean; onChange?: (on: boolean) => void; label: ReactNode; sub?: ReactNode; locked?: boolean }) {
  const id = useId();
  return (
    <label className="pick" data-locked={locked ? "" : undefined}>
      <input type="checkbox" role="switch" className="vh" checked={on} disabled={locked} aria-describedby={sub === undefined ? undefined : id} onChange={(e) => onChange?.(e.target.checked)} />
      <span className="s-switch" aria-hidden="true" />
      <span>
        <b>{label}</b>
        {sub !== undefined ? (
          <span className="tiny" id={id} style={{ display: "block" }}>
            {sub}
          </span>
        ) : null}
      </span>
    </label>
  );
}
export interface Option { value: string; label: string; disabled?: boolean }
export const Select = ({ label, hint, error, options, onChange, ...rest }: Omit<FieldProps, "children"> & { options: readonly Option[]; onChange: (value: string) => void } & Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange">) => (
  <Field label={label} hint={hint} error={error}>
    {(p) => (
      <select className="in" {...rest} {...p} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    )}
  </Field>
);
export const TextArea = ({ label, hint, error, ...rest }: Omit<FieldProps, "children"> & TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <Field label={label} hint={hint} error={error}>
    {(p) => <textarea className="in" {...rest} {...p} />}
  </Field>
);
export const Pair = ({ children }: { children: ReactNode }) => <div className="s-pair">{children}</div>;
export function Choices({ legend, children }: { legend: ReactNode; children: ReactNode }) {
  return (
    <fieldset className="col" style={{ gap: 10 }}>
      <legend className="lbl" style={{ marginBottom: 8 }}>
        {legend}
      </legend>
      {children}
    </fieldset>
  );
}
/** What is so, beside what it is called. */
export const Facts = ({ rows }: { rows: [ReactNode, ReactNode][] }) => (
  <dl className="s-facts">
    {rows.map(([k, v], i) => (
      <div key={i}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);

/** A line of a list card: an icon, what it is, a line under it, and what to do about it. */
export function Item({ icon, tone = "var(--accent)", title, sub, action, children }: { icon: IconName; tone?: string; title: ReactNode; sub?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <li className="s-line">
      <Icon name={icon} size={18} style={{ color: tone, marginTop: 2 }} />
      <div className="grow">
        <b>{title}</b>
        {sub !== undefined && sub !== null ? <div className="tiny">{sub}</div> : null}
        {children}
      </div>
      {action}
    </li>
  );
}
export function Link({ view, rest = null, children, className }: { view: StaffView; rest?: string | null; children: ReactNode; className?: string }) {
  return (
    <a
      href={`#${view}${rest === null ? "" : `/${rest}`}`}
      className={className}
      onClick={(e) => {
        e.preventDefault();
        goStaff(view, rest);
      }}
    >
      {children}
    </a>
  );
}
/** A person in a list: their letters, their name as a way to their record where there is one, and a line under it. */
export const Person = ({ id, name, sub, plain = false }: { id: string; name: string; sub?: ReactNode; plain?: boolean }) => (
  <span className="row" style={{ gap: 8 }}>
    <Avatar name={name} size={24} />
    <span style={{ minWidth: 0 }}>
      {plain ? <b dir="auto">{name}</b> : <Link view="member" rest={id}><bdi>{name}</bdi></Link>}
      {sub !== undefined && sub !== null ? <span className="tiny" style={{ display: "block" }}>{sub}</span> : null}
    </span>
  </span>
);
export const Done = ({ children }: { children: ReactNode }) => (
  <span className="row" style={{ gap: 5, color: "var(--pos)", fontWeight: 600 }}>
    <Icon name="circle-check" size={15} />
    <span>{children}</span>
  </span>
);

/** Ask before something that is not taken back by the same button. */
export function Ask({ title, children, yes, no, danger = false, busy = false, error, disabled = false, onYes, onNo }: { title: ReactNode; children?: ReactNode; yes: ReactNode; no: ReactNode; danger?: boolean; busy?: boolean; error?: unknown; disabled?: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <Sheet
      title={title}
      onClose={onNo}
      foot={
        <>
          <Btn kind="quiet" onClick={onNo}>
            {no}
          </Btn>
          <Btn kind={danger ? "danger" : "primary"} busy={busy} disabled={disabled} onClick={onYes}>
            {yes}
          </Btn>
        </>
      }
    >
      {children}
      <Problem error={error} />
    </Sheet>
  );
}
/** What went wrong with a press, read out at once. */
export function Problem({ error }: { error: unknown }) {
  const { t } = useI18n();
  if (error === null || error === undefined) return null;
  return (
    <Note tone="t-danger" icon="circle-alert" alert>
      {sayError(t, error)}
    </Note>
  );
}

/** A part whose door Adminium does not have yet: what it is for, and what to do meanwhile. Never a button that pretends. */
export function Waits({ door }: { door: StaffDoorId }) {
  const { t } = useI18n();
  return (
    <State tone="t-n" icon="clock" title={t("waits.title")}>
      {t(`waits.${door}`)}
    </State>
  );
}
/** What a read leaves on the page while there is nothing to draw: loading, a door that waits, or a studio out of reach. */
export function Pending({ read }: { read: Read<unknown> }) {
  const { t } = useI18n();
  const port = useStaff((s) => s.port);
  if (read.status === "loading") return <Busy />;
  if (read.status === "waiting") return <Waits door={read.door} />;
  if (read.status !== "error") return null;
  // Adminium gives a role nothing before its second factor is there: that is what to say, not that the role may not.
  if (port?.me().secondFactorNeeded === true && (read.error as { status?: unknown } | null)?.status === 403) {
    return <State tone="t-info" icon="shield-check" title={t("err.factor")} action={<Btn small icon="refresh-cw" onClick={read.reload}>{t("common.tryAgain")}</Btn>} />;
  }
  return (
    <State tone="t-warn" icon={isBusy(read.error) ? "hourglass" : "wifi-off"} title={sayError(t, read.error)} action={<Btn small icon="refresh-cw" onClick={read.reload}>{t("common.tryAgain")}</Btn>}>
      {t("err.nothingMadeUp")}
    </State>
  );
}
export function Busy() {
  const { t } = useI18n();
  return (
    <div className="row" role="status" style={{ justifyContent: "center", padding: 32, color: "var(--fg-muted)" }}>
      <Icon name="loader-circle" size={20} className="spin" />
      <span>{t("common.loading")}</span>
    </div>
  );
}
export const Count = ({ n, tone = "t-n" }: { n: number; tone?: Tone }) => (
  <span className={`chip ${tone}`}>
    <Mono>{n}</Mono>
  </span>
);
