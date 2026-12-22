/**
 * What the law protects most, kept apart from everything made of rows: who answered health questions, and the proof of a
 * serious reason. Neither is in a list, an export, a search, a mail or the bin. Adminium's own doors write them, and each
 * opening is written down.
 *
 * The answers themselves are in Forms, in a special table of its own; a row here says whose they are. Whoever teaches a
 * person's next class reaches the row through the booking, from the day before, and the answers through the row. A manager
 * and a front desk reach neither.
 */
import { addOnLink, at, choice, createdAt, fk, id, int, opt, table, text, type Table } from "../columns.ts";

const PROOF_MB = 10 * 1024 * 1024;

export const HEALTH_CONSENTS: Table = table(
  "health_consents",
  "Consent to health questions",
  "Consents to health questions",
  [
    id,
    fk("person_id", "people", "Person", false, { unique: true }),
    { ...addOnLink("answer_id", "forms", "health_answers", "Answers"), type: "text", maxLength: 64 },
    int("consent_version", "Version of the consent"),
    fk("given_by_id", "people", "Given by the guardian", true),
    at("confirmed_at", "Confirmed"),
  ],
  { special: { subject: "person_id" } },
);

/**
 * A membership somebody asks to end for a serious reason: that there is one, never why. Adminium makes the row and closes
 * it; the mail that asks for a proof hangs on it.
 */
export const SERIOUS_REQUESTS: Table = table("serious_requests", "Request to end for a serious reason", "Requests to end for a serious reason", [
  id,
  createdAt,
  text("ref", 64, "Reference", { unique: true }),
  fk("membership_id", "memberships", "Membership"),
  fk("person_id", "people", "Member", true, { rules: { copy: { via: "membership_id", from: "person_id" } } }),
  fk("payer_id", "people", "Paid by", true, { rules: { copy: { via: "membership_id", from: "payer_id" } } }),
  fk("location_id", "locations", "Sold at", true, { rules: { copy: { via: "membership_id", from: "location_id" } } }),
  fk("plan_id", "membership_plans", "Plan", true, { rules: { copy: { via: "membership_id", from: "plan_id" } } }),
  text("plan_name", 80, "Plan's name", { ...opt, rules: { personal: false, copy: { via: "plan_id", from: "name" } } }),
  // Who is written to: the address and language of whoever pays, as they are now. The page closes thirty days after.
  text("payer_email", 254, "Payer's e-mail", { ...opt, semantic: "email", rules: { copy: { via: "membership_id", from: "email", mode: "always" } } }),
  text("language", 16, "Language", { ...opt, rules: { copy: { via: "membership_id", from: "language", mode: "always" } } }),
  at("proof_until", "A document can be sent until", { ...opt, rules: { stamp: { set: { addMinutes: { hours: 720 } }, on: "create" } } }),
  choice("state", "Status", { open: "Waiting for the owner", decided: "Decided" }, { default: "open", tones: { open: "warn", decided: "neutral" } }),
]);

/** One file for one request, open for thirty days; its bytes go at the decision. */
export const SERIOUS_REASON_FILES: Table = table(
  "serious_reason_files",
  "Proof of a serious reason",
  "Proofs of serious reasons",
  [
    id,
    fk("request_id", "serious_requests", "Request", false, { unique: true }),
    fk("person_id", "people", "Person"),
    text("file", 64, "File", { ...opt, rules: { file: { accept: ["pdf", "jpeg", "png"], maxBytes: PROOF_MB, upload: { kinds: ["pdf", "jpg", "png"], maxBytes: PROOF_MB } } } }),
  ],
  { special: { subject: "person_id", proof: { file: "file", for: "request_id", person: ["payer_id", "person_id"], open: { column: "state", in: ["open"] }, from: "created_at", days: 30 } } },
);

export const SPECIAL_TABLES: Table[] = [HEALTH_CONSENTS, SERIOUS_REQUESTS, SERIOUS_REASON_FILES];
