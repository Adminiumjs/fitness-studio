/**
 * Screens in a test: drawn into a page of `happy-dom`, pressed and typed into as a person would. A file that uses it says
 * `// @vitest-environment happy-dom` on its first line.
 */
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";

import { MemberApp } from "../app/MemberApp.tsx";
import { SampleWorld, type WorldOptions } from "../data/sample-world.ts";
import { addWords, I18nProvider } from "../i18n/index.tsx";
import { MESSAGES } from "../i18n/messages.ts";
import { app, EMPTY, refresh } from "../state/app.ts";
import type { MemberView } from "../surface-nav.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

for (const [tag, words] of Object.entries(MESSAGES)) addWords(tag, words);

let root: Root | null = null;
let page: HTMLElement | null = null;
/** Let every read that is on its way land. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 4 || (i < 400 && document.querySelector(".spin") !== null); i += 1) await act(async () => { await new Promise((r) => setTimeout(r, i < 4 ? 0 : 10)); });
}
export async function clean(): Promise<void> {
  if (root !== null) await act(async () => root!.unmount());
  page?.remove();
  root = page = null;
}
export async function draw(node: ReactElement, locale = "en-US"): Promise<HTMLElement> {
  await clean();
  page = document.createElement("div");
  document.body.append(page);
  root = createRoot(page);
  await act(async () => root!.render(<I18nProvider locale={locale}>{node}</I18nProvider>));
  await settle();
  return page;
}

export interface Opened {
  page: HTMLElement;
  world: SampleWorld;
}
/** The member side on the sample studio, at one screen, as one person. */
export async function openMember(view: MemberView, options: WorldOptions & { rest?: string; forId?: string; place?: string; locale?: string; prepare?: (world: SampleWorld) => void } = {}): Promise<Opened> {
  const world = new SampleWorld(options);
  options.prepare?.(world);
  app.set({ ...EMPTY, port: world, view, rest: options.rest ?? null, forId: options.forId ?? null, place: options.place ?? null });
  await refresh();
  return { page: await draw(<MemberApp />, options.locale), world };
}

const words = (el: Element): string => (el.getAttribute("aria-label") ?? el.textContent ?? "").replace(/\s+/g, " ").trim();
export const textOf = (el: Element | null | undefined): string => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
/** The control with these words, by what a reader hears. */
export function control(within: ParentNode, name: string | RegExp, tags = "button, a, summary"): HTMLElement {
  const all = [...within.querySelectorAll<HTMLElement>(tags)];
  const hit = all.find((el) => (typeof name === "string" ? words(el) === name : name.test(words(el))));
  if (hit === undefined) throw new Error(`no control "${String(name)}" among: ${all.map(words).join(" | ")}`);
  return hit;
}
export const has = (within: ParentNode, name: string | RegExp): boolean => [...within.querySelectorAll<HTMLElement>("button, a, summary")].some((el) => (typeof name === "string" ? words(el) === name : name.test(words(el))));
export async function press(el: HTMLElement): Promise<void> {
  await act(async () => el.click());
  await settle();
}
export async function type(el: Element | null, value: string): Promise<void> {
  if (el === null) throw new Error("nothing to type into");
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
  await settle();
}
/** The field under a label. */
export function field(within: ParentNode, label: string | RegExp): HTMLInputElement {
  const all = [...within.querySelectorAll("label")];
  const hit = all.find((l) => (typeof label === "string" ? textOf(l) === label : label.test(textOf(l))));
  const el = hit?.htmlFor ? document.getElementById(hit.htmlFor) : hit?.querySelector("input");
  if (el == null) throw new Error(`no field "${String(label)}" among: ${all.map(textOf).join(" | ")}`);
  return el as HTMLInputElement;
}
export const dialog = (): HTMLElement => {
  const el = document.querySelector<HTMLElement>('[role="dialog"]');
  if (el === null) throw new Error("no sheet is open");
  return el;
};
