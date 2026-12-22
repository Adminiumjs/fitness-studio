/**
 * The studio's texts: beside the e-mail for the four things that cannot wait for an inbox, sent through the studio's own
 * Twilio or Telnyx account and only to a person who ticked the box on their account page and has not said STOP. Adminium
 * checks that at every send, with the sending hours and the daily limit, and adds the line that says how to stop.
 *
 * A text carries no link, no code, and nothing about late cancels, fees or money.
 */
import { l, LOCALES, type Tag } from "./labels.ts";
import { fillMarks } from "./emails.ts";
import { TEXT_KINDS, templateKey, type TextKind } from "./mail-kinds.ts";
import { MAIL_WORDS } from "./mail-words/index.ts";
import { PAGE_WORDS } from "./page-words.ts";

/** Staff may read an answer such as "running late". The owner can turn it off in Adminium. */
export const TEXT_REPLIES = "on";

const booking = { "{T}": "{{booking.title}}", "{D}": "{{booking.starts_at.day_month}}", "{H}": "{{booking.starts_at.time}}", "{PLACE}": "{{booking.location.name}}" };
const MARKS: Record<TextKind, Record<string, string>> = {
  reminder_text: booking,
  list_booked_text: { ...booking, "{UH}": "{{booking.promoted_free_until.time}}" },
  class_cancelled_text: booking,
  list_offer_text: { "{T}": "{{session.title}}", "{D}": "{{session.starts_at.day_month}}", "{H}": "{{session.starts_at.time}}", "{UH}": "{{waiting.offer_until.time}}" },
};
const kinds = Object.keys(TEXT_KINDS) as TextKind[];

export function textTemplates() {
  return kinds.map((kind) => ({
    key: templateKey(kind),
    name: l(TEXT_KINDS[kind]),
    locales: Object.fromEntries(LOCALES.map((tag) => [tag, { body: fillMarks(MAIL_WORDS[tag].text[kind], MARKS[kind]) }])) as Record<Tag, { body: string }>,
  }));
}

/** The box on the account page: its words are what the consent log keeps, so a change of them is a new version. */
export const TEXT_BOX_VERSION = 1;
export const TEXT_CONSENT = {
  column: "texts_ok",
  phone: "phone",
  class: "service",
  wording: { version: TEXT_BOX_VERSION, text: Object.fromEntries(LOCALES.map((tag) => [tag, PAGE_WORDS[tag]["account.texts"]!])) },
};
