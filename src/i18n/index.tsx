/**
 * The words at run time: `t(key, params)` with `{name}` holes, the language and its direction, and `rich` for a sentence
 * whose dates, times and amounts are set in the figures' face. A language the app has no words for reads English, and a
 * key is never shown.
 */
import { createContext, Fragment, useContext, useMemo, type ReactNode } from "react";

import { useLanguage } from "./locale.ts";
import { EN, type MessageKey } from "./en.ts";

export type Params = Record<string, string | number>;
export type T = (key: MessageKey, params?: Params) => string;
/** The same sentence with each hole drawn: a string or number in the figures' face, a node as it is. */
export type Rich = (key: MessageKey, params?: Record<string, ReactNode>) => ReactNode;

const RTL = new Set(["ar", "he", "fa", "ur"]);
export const dirFor = (tag: string): "ltr" | "rtl" => (RTL.has(tag.split("-")[0]!.toLowerCase()) ? "rtl" : "ltr");

export function fill(raw: string, params?: Params): string {
  if (params === undefined) return raw;
  return raw.replace(/\{(\w+)\}/g, (hole, name: string) => (name in params ? String(params[name]) : hole));
}

const loaded = new Map<string, Record<string, string>>();
export const addWords = (locale: string, words: Record<string, string>): void => void loaded.set(locale, words);
export const hasWords = (locale: string): boolean => loaded.has(locale);
const wordFor = (locale: string, key: MessageKey): string => loaded.get(locale)?.[key] ?? EN[key];

export function translator(locale: string): T {
  return (key, params) => fill(wordFor(locale, key), params);
}

/**
 * A figure, code, date or time: the figures' face, never broken by the direction of the text around it. That face has no
 * Arabic letters, so a date written in Arabic keeps the text's own.
 */
export const Mono = ({ children }: { children: ReactNode }) => <bdi className={typeof children === "string" && /[\u0600-\u06ff]/.test(children) ? undefined : "m"}>{children}</bdi>;

/** `*so*` in a sentence is bold; `{name}` takes what was given. */
export function richly(raw: string, params: Record<string, ReactNode> = {}): ReactNode {
  const holes = (text: string, at: string) =>
    text.split(/(\{\w+\})/).map((part, i) => {
      const name = /^\{(\w+)\}$/.exec(part)?.[1];
      if (name === undefined || !(name in params)) return part;
      const v = params[name];
      return <Fragment key={`${at}-${String(i)}`}>{typeof v === "string" || typeof v === "number" ? <Mono>{v}</Mono> : v}</Fragment>;
    });
  return raw.split(/(\*[^*]+\*)/).map((part, i) => (part.startsWith("*") && part.endsWith("*") && part.length > 2 ? <b key={i}>{holes(part.slice(1, -1), String(i))}</b> : <Fragment key={i}>{holes(part, String(i))}</Fragment>));
}

export interface I18n {
  t: T;
  rich: Rich;
  locale: string;
  dir: "ltr" | "rtl";
}
const make = (locale: string): I18n => ({ t: translator(locale), rich: (key, params) => richly(wordFor(locale, key), params), locale, dir: dirFor(locale) });

const Ctx = createContext<I18n>(make("en-US"));

export function I18nProvider({ locale = "en-US", children }: { locale?: string; children: ReactNode }) {
  const value = useMemo(() => make(locale), [locale]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useI18n = (): I18n => useContext(Ctx);

/** The page's words in the language the page speaks now (`locale.ts`): the root of each side. */
export function LanguageRoot({ children }: { children: ReactNode }) {
  return <I18nProvider locale={useLanguage()}>{children}</I18nProvider>;
}
