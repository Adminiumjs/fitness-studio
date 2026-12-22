/**
 * The studio's health questions as Adminium answers them, read into what the page draws: one language of the form, each
 * question with its choices, and what somebody said before as lines to read.
 */
import type { PublicHealthState } from "@adminiumjs/public-client";

import { dayIn } from "../i18n/format.ts";
import { matchLanguage } from "../i18n/locale.ts";
import type { HealthQuestion, HealthValues, HealthView } from "./port.ts";

type Words = Record<string, string>;
interface Asked { id: string; kind: string; label: Words; help?: Words; required?: boolean; choices?: { id: string; label: Words }[]; showIf?: { question: string; is?: string | number; includes?: string; atLeast?: number; atMost?: number } }
const KINDS: readonly HealthQuestion["kind"][] = ["short", "long", "one", "several", "date", "number"];

/** The page's language where the form has it, else the form's own first. */
export function languageOf(form: { languages: string[]; defaultLanguage: string }, wanted = typeof document === "undefined" ? "" : document.documentElement.lang): string {
  const now = matchLanguage(wanted) ?? wanted;
  return form.languages.find((l) => l === now) ?? form.languages.find((l) => l.split("-")[0] === now.split("-")[0]) ?? form.defaultLanguage;
}
const inWords = (words: Words | undefined, language: string): string => words?.[language] ?? Object.values(words ?? {})[0] ?? "";

export function questionsOf(asked: readonly unknown[], language: string): HealthQuestion[] {
  return (asked as Asked[]).flatMap((q): HealthQuestion[] => {
    const kind = KINDS.find((k) => k === q.kind);
    if (kind === undefined) return [];
    const on = q.showIf;
    const is = (value: unknown): boolean =>
      on === undefined ? true
        : on.includes !== undefined ? Array.isArray(value) && value.includes(on.includes)
        : on.is !== undefined ? value === on.is || Number(value) === on.is
        : value !== undefined && value !== "" && Number(value) >= (on.atLeast ?? -Infinity) && Number(value) <= (on.atMost ?? Infinity);
    return [{
      id: q.id, kind, label: inWords(q.label, language), help: q.help === undefined ? null : inWords(q.help, language), required: q.required === true,
      choices: (q.choices ?? []).map((c) => ({ id: c.id, label: inWords(c.label, language) })), shownFor: on === undefined ? null : { question: on.question, is },
    }];
  });
}
/** What is asked after these answers: a question that hangs on an earlier one only when that was answered so. */
export function shownNow(questions: readonly HealthQuestion[], values: HealthValues): HealthQuestion[] {
  const shown: HealthQuestion[] = [];
  for (const q of questions) if (q.shownFor === null || (shown.some((x) => x.id === q.shownFor!.question) && q.shownFor.is(values[q.shownFor.question]))) shown.push(q);
  return shown;
}
/** Each answer in words, in the order asked. */
export const linesOf = (questions: readonly HealthQuestion[], values: HealthValues): { question: string; answer: string }[] =>
  questions.flatMap((q) => {
    const v = values[q.id];
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)) return [];
    const label = (id: unknown) => q.choices.find((c) => c.id === id)?.label ?? String(id);
    return [{ question: q.label, answer: q.kind === "one" ? label(v) : Array.isArray(v) ? v.map(label).join(", ") : String(v) }];
  });

export function healthOf(state: PublicHealthState, zone: string): HealthView {
  const { form, kept, may } = state;
  const language = form === null ? null : languageOf(form);
  const day = (at: string | null) => (at === null ? null : dayIn(at, zone));
  return {
    form: form === null ? null : { language: language!, intro: form.intro === undefined ? null : inWords(form.intro, language!), questions: questionsOf(form.questions, language!), consent: inWords(form.consent.words, language!), version: form.consent.version },
    given: kept === null ? null : { seen: kept.seen, waiting: kept.state === "waiting", yours: kept.yours, lines: linesOf(questionsOf(kept.asked, language ?? kept.language), kept.values), values: kept.values, confirmedOn: day(kept.confirmedAt ?? kept.givenAt), keptUntil: day(kept.confirmBy) },
    stop: may.answer ? null : may.why === "age-unknown" ? "born" : may.why === "guardian-only" ? "guardian" : null,
    both: may.both,
  };
}
