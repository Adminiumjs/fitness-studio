/**
 * Members, guardians and children, and what each has signed.
 *
 * ONE claimed table for every person of the studio: a member, a guardian and a child are all `people`. What a person may
 * do comes from other rows (a membership, a pack, a guardian link), never from a kind on the person. A child has no
 * address of their own until a guardian invites them to a sign-in.
 */
import { at, bool, choice, clientKey, copied, createdAt, date, fk, id, int, longText, opt, stampNow, stampWho, table, text, type Table } from "../columns.ts";

export const PEOPLE_TABLE: Table = table(
  "people",
  "Person",
  "People",
  [
    id,
    createdAt,
    clientKey,
    // Both empty only once the person asked to be erased; a child has no address.
    text("name", 120, "Name", { semantic: "name", ...opt }),
    text("email", 254, "E-mail", { semantic: "email", unique: true, ...opt, rules: { normalize: "email", validation: { format: "email" } } }),
    text("phone", 32, "Phone", { ...opt, rules: { validation: { format: "phone" } } }),
    text("language", 16, "Language", opt),
    text("photo", 500, "Photo", { ...opt, semantic: "image" }),
    // Asked of a child, and of anybody a class has an age for: by a guardian, or at the desk.
    date("born_on", "Date of birth", { ...opt, rules: { notAfter: "today" } }),
    // Under the age of majority: buys nothing, and never confirms a guardian.
    bool("minor", "Under the age of majority", false),
    fk("home_location_id", "locations", "Home location", true),
    choice("state", "Status", { active: "Active", invited: "Invited", blocked: "Blocked" }, { default: "active", tones: { active: "pos", invited: "info", blocked: "danger" } }),
    // No booking until then, after too many late cancels and missed classes.
    at("blocked_until", "Can book again from", opt),
    choice("made_by", "Added by", { self: "Themself", guardian: "A guardian", desk: "The studio" }, { default: "self" }),
    // Reminders before a class, and texts beside the e-mails. The yes to texts and its words are kept in Adminium's own log.
    bool("reminders", "Remind before a class", true),
    bool("texts_ok", "Texts about classes", false),
    text("short_name", 80, "Short name", { ...opt, rules: { formula: { shortName: "name" } } }),
  ],
  { keyField: "name" },
);

/**
 * A guardian's link to a child or a teenager: invited, active, ended. Active only with two proofs: the guardian proved
 * their mailbox, and the person accepted or the studio checked outside the app.
 */
export const GUARDIAN_LINKS: Table = table(
  "guardian_links",
  "Guardian link",
  "Guardian links",
  [
    id,
    createdAt,
    fk("guardian_id", "people", "Guardian"),
    fk("child_id", "people", "Child"),
    // Kept on the link, so whoever reads a child's links never needs the guardian's own row.
    text("guardian_name", 120, "Guardian's name", { ...opt, semantic: "name", rules: { copy: { via: "guardian_id", from: "name", mode: "always", follow: true } } }),
    choice("state", "Status", { invited: "Invited", active: "Active", ended: "Ended" }, { default: "invited", tones: { invited: "info", active: "pos", ended: "neutral" } }),
    choice("started_by", "Asked by", { guardian: "The guardian", child: "The teenager", desk: "The studio" }),
    at("guardian_proved_at", "Guardian proved their mailbox", opt),
    at("child_accepted_at", "Teenager accepted", opt),
    at("desk_confirmed_at", "Studio confirmed", opt),
    text("desk_confirmed_by", 120, "Confirmed by", opt),
    text("desk_check", 200, "How the studio checked", opt),
    at("invite_ends_at", "Invitation ends", opt),
    at("ended_at", "Ended", { ...opt, rules: stampNow("state", ["ended"]) }),
    choice("ended_by", "Ended by", { student: "The teenager", guardian: "The guardian", desk: "The studio", age: "Came of age" }, opt),
  ],
  { unique: [["guardian_id", "child_id"]] },
);

/** House rules signed by typing one's name: one a person and version, never changed and never deleted. */
export const RULE_SIGNATURES: Table = table(
  "rule_signatures",
  "House rules signed",
  "House rules signed",
  [
    id,
    fk("person_id", "people", "Person"),
    fk("rules_id", "house_rules", "House rules"),
    int("version", "Version", { ...opt, rules: copied("rules_id", "version") }),
    text("typed_name", 120, "Name as typed", { ...opt, semantic: "name" }),
    // For a child: the guardian who signed.
    fk("given_by_id", "people", "Signed by the guardian", true),
    choice("where", "Signed", { online: "Online", kiosk: "On the tablet" }, { default: "online" }),
    at("signed_at", "Signed", { ...opt, rules: { stamp: { set: "now", on: "create", strict: true } } }),
  ],
  { unique: [["person_id", "rules_id"]] },
);

/** A line about a member for the studio's own use. */
export const NOTES: Table = table(
  "notes",
  "Note",
  "Notes",
  [
    id,
    createdAt,
    fk("person_id", "people", "Person"),
    // The screen says so beside the field: no health details here.
    longText("body", "Note (no health details)", { rules: { personal: true } }),
    text("written_by", 120, "By", { ...opt, rules: stampWho }),
  ],
);

export const PEOPLE_TABLES: Table[] = [PEOPLE_TABLE, GUARDIAN_LINKS, RULE_SIGNATURES, NOTES];
