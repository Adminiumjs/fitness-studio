/**
 * The studio's e-mails, as Adminium sends them: the table they wait in, who gets them, and what queues each.
 *
 * One is here: the receipt of a withdrawal sent with no sign-in. The law asks for it at once, so it can't wait for the
 * others. It is the legal kit's own producer and words; only the address line and what the contract is called are ours.
 */
import { receiptProducer, receiptTemplate } from "@adminiumjs/legal-kit/manifest";

const TEMPLATE = "fitness-withdrawal-notice";
const KIND = "withdrawal_notice";
const LINK = "notice_id";
const FOOTER = "{{appName}} · {{practice.address}} · {{practice.email}}";
const CONTRACT = { "en-US": "Contract, as you typed it", "de-DE": "Vertrag, wie eingegeben", "fr-FR": "Contrat, tel que saisi", "da-DK": "Aftale, som skrevet", "cs-CZ": "Smlouva, jak byla napsána", "ar-EG": "العقد كما كُتب", "zh-CN": "合同（按填写原样）", "zh-TW": "合約（依填寫原樣）" };

export const OUTBOX_WORD = {
  table: "outbox",
  columns: { kind: "kind", status: "status", to: "to_address", language: "language", due: "due_at", sentAt: "sent_at", error: "error", skipReason: "skip_reason", subjectOverride: "subject_override", bodyOverride: "body_override", repeatKey: "repeat_key" },
  links: { withdrawal: LINK },
  recipient: { via: "person_id", table: "people", email: "email", name: "name", language: "language" },
  settings: { table: "settings", name: "studio_name", replyTo: "email", phone: "phone" },
  kinds: { [KIND]: TEMPLATE },
  classes: { [KIND]: "service" },
  producers: [{ ...receiptProducer({ kind: KIND, table: "withdrawal_notices" }), link: LINK }],
};

interface Block { id: string; data: Record<string, unknown> }
interface Letter { subject: string; preheader: string; blocks: Block[] }

/** In English the kit says "cancellation" for both; here a cancellation is another page, so the receipt says "withdrawal". */
function inOurEnglish(letter: Letter): Letter {
  const say = (s: string) => s.replace("Cancelling", "Withdrawing from").replace("your cancellation", "your withdrawal").replace("checks it against the order", "checks it against your contract").replace("was cancelled", "was withdrawn from");
  return JSON.parse(JSON.stringify(letter), (_key, value: unknown) => (typeof value === "string" ? say(value) : value)) as Letter;
}

export function emailTemplates(): unknown[] {
  const footer = Object.fromEntries(Object.keys(CONTRACT).map((tag) => [tag, FOOTER]));
  const letter = receiptTemplate({ key: TEMPLATE, identity: { name: "{{appName}}", address: "{{practice.address}}", email: "{{practice.email}}" }, orderNumber: CONTRACT, footer }) as { name: Record<string, string>; locales: Record<string, Letter> };
  return [{ ...letter, name: { ...letter.name, "en-US": "Withdrawal received" }, locales: { ...letter.locales, "en-US": inOurEnglish(letter.locales["en-US"]!) } }];
}
