/** The small parts both sides are drawn from. Their classes are Tempo's (`styles/tempo.css`); a look changes tokens only. */
import { useId, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode } from "react";

import { Mono } from "../i18n/index.tsx";
import { FLIPPED, ICONS, type IconName } from "./icons.ts";

export { Mono };
export type { IconName };
export type Tone = "t-pos" | "t-warn" | "t-danger" | "t-info" | "t-acc" | "t-n";

export function Icon({ name, size = 16, className, style }: { name: IconName; size?: number; className?: string; style?: CSSProperties }) {
  const Glyph = ICONS[name];
  return <Glyph size={size} strokeWidth={2} aria-hidden="true" className={className} style={{ flexShrink: 0, display: "block", ...style }} {...(FLIPPED.has(name) ? { "data-flip": "" } : {})} />;
}

type BtnKind = "plain" | "primary" | "second" | "danger" | "quiet";
const KIND: Record<BtnKind, string> = { plain: "", primary: "btn-p", second: "btn-2", danger: "btn-d", quiet: "btn-q" };
const classes = (...list: (string | false | undefined)[]) => list.filter((c): c is string => typeof c === "string" && c !== "").join(" ");

export interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: BtnKind;
  small?: boolean;
  wide?: boolean;
  icon?: IconName;
  /** The press is on its way: a second one does nothing. */
  busy?: boolean;
}
export function Btn({ kind = "plain", small = false, wide = false, icon, busy = false, className, children, type = "button", disabled, ...rest }: BtnProps) {
  return (
    <button type={type} className={classes("btn", KIND[kind], small && "btn-sm", wide && "btn-wide", className)} disabled={disabled === true || busy} {...(busy ? { "aria-busy": true } : {})} {...rest}>
      {busy ? <Icon name="loader-circle" className="spin" /> : icon !== undefined ? <Icon name={icon} /> : null}
      {children !== undefined ? <span>{children}</span> : null}
    </button>
  );
}
export function IconBtn({ icon, label, kind = "plain", small = false, className, ...rest }: { icon: IconName; label: string; kind?: BtnKind; small?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={classes("btn btn-icon", KIND[kind], small && "btn-sm", className)} aria-label={label} {...rest}>
      <Icon name={icon} size={17} />
    </button>
  );
}
/** A link inside the app: a real address, opened without leaving the page. */
export function Go({ href, onGo, children, ...rest }: { href: string; onGo: () => void } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onGo();
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

export const Chip = ({ tone = "t-n", icon, wrap = false, children }: { tone?: Tone; icon?: IconName; wrap?: boolean; children: ReactNode }) => (
  <span className={classes("chip", tone, wrap && "chip-wrap")}>
    {icon !== undefined ? <Icon name={icon} size={13} /> : null}
    <span>{children}</span>
  </span>
);

/** A line set apart. `alert` is read out at once, `live` when the reader pauses. */
export function Note({ tone = "t-info", icon = "info", alert = false, live = false, id, children }: { tone?: Tone; icon?: IconName; alert?: boolean; live?: boolean; id?: string; children: ReactNode }) {
  return (
    <div className={`note ${tone}`} role={alert ? "alert" : live ? "status" : "note"} id={id}>
      <Icon name={icon} size={17} />
      <div className="grow">{children}</div>
    </div>
  );
}

export const initialsOf = (name: string): string => name.split(/\s+/).filter((w) => w !== "").map((w) => w[0]!).slice(0, 2).join("").toUpperCase();
export const Avatar = ({ name, photo = null, size = 32 }: { name: string; photo?: string | null; size?: number }) => (
  <span className="av" aria-hidden="true" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}>
    {photo !== null ? <img src={photo} alt="" loading="lazy" /> : initialsOf(name)}
  </span>
);

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}
/** A label, its control, and the hint or the problem under it, tied together for a reader. */
export function Field({ label, hint, error, children }: FieldProps) {
  const id = useId();
  const said = error ?? hint;
  return (
    <div className="fld">
      <label className="lbl" htmlFor={id}>
        {label}
      </label>
      {children({ id, ...(said === undefined || said === null ? {} : { "aria-describedby": `${id}-h` }), ...(error === undefined || error === null ? {} : { "aria-invalid": true as const }) })}
      {error !== undefined && error !== null ? (
        <span className="err" id={`${id}-h`}>
          {error}
        </span>
      ) : hint !== undefined && hint !== null ? (
        <span className="tiny" id={`${id}-h`}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}
export const TextField = ({ label, hint, error, className, ...rest }: Omit<FieldProps, "children"> & InputHTMLAttributes<HTMLInputElement>) => (
  <Field label={label} hint={hint} error={error}>
    {(p) => <input className={classes("in", className)} {...rest} {...p} />}
  </Field>
);

export function Check({ checked, onChange, label, sub, disabled }: { checked: boolean; onChange: (on: boolean) => void; label: ReactNode; sub?: ReactNode; disabled?: boolean }) {
  return (
    <label className="pick">
      <input type="checkbox" className="vh" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="box" aria-hidden="true">
        {checked ? <Icon name="check" size={14} /> : null}
      </span>
      <span>
        <span style={{ fontWeight: 600 }}>{label}</span>
        {sub !== undefined ? (
          <span className="tiny" style={{ display: "block" }}>
            {sub}
          </span>
        ) : null}
      </span>
    </label>
  );
}
export function Radio({ name, checked, onChange, label, sub }: { name: string; checked: boolean; onChange: () => void; label: ReactNode; sub?: ReactNode }) {
  return (
    <label className="pick">
      <input type="radio" className="vh" name={name} checked={checked} onChange={onChange} />
      <span className="radio" aria-hidden="true" />
      <span>
        <span style={{ fontWeight: 600 }}>{label}</span>
        {sub !== undefined ? (
          <span className="tiny" style={{ display: "block" }}>
            {sub}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export const Card = ({ children, className, style, as: As = "section", ...rest }: { children: ReactNode; className?: string; style?: CSSProperties; as?: "section" | "article" | "div"; "aria-label"?: string }) => (
  <As className={classes("card pad col", className)} style={style} {...rest}>
    {children}
  </As>
);
/** A row that opens something: the whole width is the target. */
export const LineLink = ({ children, sub, href, onGo }: { children: ReactNode; sub?: ReactNode; href: string; onGo: () => void }) => (
  <Go href={href} onGo={onGo} className="line-link">
    <span className="grow">
      {children}
      {sub !== undefined ? (
        <span className="tiny" style={{ display: "block", fontWeight: 500 }}>
          {sub}
        </span>
      ) : null}
    </span>
    <Icon name="chevron-right" />
  </Go>
);
