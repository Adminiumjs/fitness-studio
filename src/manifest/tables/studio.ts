/**
 * The studio itself: its settings, its locations and who works where, its rooms and the places in them, its kinds of
 * class, its instructors and how each is paid, and the house rules.
 *
 *   - One clock and one legal entity an install: every location shares the time zone Adminium's connection has.
 *   - A booking rule is the studio's (`settings`), a location's or a kind of class's: an empty one there means "as the
 *     studio". What holds for a class is worked out onto the class itself (`timetable.ts`), so nothing that books has to
 *     read three tables.
 *   - How an instructor is paid is a table of its own (`pay_rules`), so a manager and the front desk read who teaches and
 *     never what they earn.
 */
import { euSettingsColumns } from "@adminiumjs/legal-kit/manifest";

import { addOnLink, at, bool, choice, copied, createdAt, date, decimal, fk, flag, hhmm, id, int, longText, money, opt, stampNow, staffUser, stampWho, table, text, type Column, type Table } from "../columns.ts";

export const WEEKDAY_VALUES = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
/** How booking opens: so many days ahead, or the whole week at one moment. */
const OPENING = { rolling: "So many days ahead", weekly: "Each week at one time" };

/** The booking rules a location or a kind of class may set for itself; empty: as the studio. */
const ownRules = (): Column[] => [
  int("cancel_hours", "Free to cancel until (hours before)", { ...opt, rules: { validation: { min: 0, max: 168 } } }),
  int("list_cutoff_hours", "Waiting list stops (hours before)", { ...opt, rules: { validation: { min: 0, max: 72 } } }),
  int("open_days", "Bookable ahead (days)", { ...opt, rules: { validation: { min: 1, max: 365 } } }),
];

export const SETTINGS: Table = table(
  "settings",
  "Studio settings",
  "Studio settings",
  [
    id,
    // Who the studio is. Empty on a new install until the owner types them: nothing is made up.
    text("studio_name", 80, "Studio name", { ...opt, rules: { personal: false } }),
    text("legal_name", 140, "Legal name", { ...opt, rules: { personal: false } }),
    text("mark", 2, "Letters on the tile", opt),
    text("tagline", 120, "Tagline", opt),
    text("address", 200, "Address", { ...opt, rules: { personal: false } }),
    text("country", 2, "Country", { ...opt, rules: { validation: { minLength: 2, maxLength: 2 } } }),
    text("email", 254, "Studio e-mail", { ...opt, rules: { personal: false, validation: { format: "email" } } }),
    text("phone", 32, "Studio phone", { ...opt, rules: { personal: false, validation: { format: "phone" } } }),
    text("logo", 500, "Logo", { ...opt, semantic: "image" }),
    text("accent", 7, "Accent colour", opt),
    choice("look", "Look", { tempo: "Tempo", soft: "Soft", poster: "Poster" }, { default: "tempo" }),
    text("announcement", 140, "Announcement", opt),
    text("currency", 3, "Currency", { default: "EUR" }),
    decimal("vat_rate", "VAT in the prices (%)", 2, { default: 0, rules: { personal: false, validation: { min: 0, max: 50 } } }),
    // Whose law the pages are written for, and the age from which a person may have a sign-in of their own.
    choice("legal_profile", "Legal profile", { de: "Germany", uk: "United Kingdom", us: "United States", other: "Another country" }, { default: "other" }),
    int("consent_age", "Own sign-in from age", { default: 16, rules: { validation: { min: 13, max: 18 } } }),
    int("age_of_majority", "Age of majority", { default: 18, rules: { validation: { min: 16, max: 21 } } }),
    // ── booking ──
    choice("opening", "Booking opens", OPENING, { default: "weekly" }),
    int("open_days", "Bookable ahead (days)", { default: 14, rules: { validation: { min: 1, max: 365 } } }),
    choice("release_day", "Next week opens on", WEEKDAY_VALUES, { default: "sun" }),
    hhmm("release_time", "Next week opens at", true),
    int("members_earlier_hours", "Members book earlier by (hours)", { default: 0, rules: { validation: { min: 0, max: 336 } } }),
    int("weeks_ahead", "Classes made ahead (weeks)", { default: 4, rules: { validation: { min: 1, max: 26 } } }),
    int("cancel_hours", "Free to cancel until (hours before)", { default: 12, rules: { validation: { min: 0, max: 168 } } }),
    int("hold_minutes", "A place is held while paying (minutes)", { default: 30, rules: { validation: { min: 5, max: 120 } } }),
    int("pass_minutes", "The pass opens before class (minutes)", { default: 60, rules: { validation: { min: 5, max: 240 } } }),
    int("no_show_minutes", "Missed after the start (minutes)", { default: 10, rules: { validation: { min: 0, max: 60 } } }),
    int("reminder_hours", "Reminder before class (hours)", { default: 24, rules: { validation: { min: 1, max: 72 } } }),
    // One e-mail a person, after their first class ever: an offer, so it goes only to those who said yes to offers.
    bool("follow_up_on", "Write after the first visit", false),
    // ── the waiting list ──
    int("list_cutoff_hours", "Waiting list stops (hours before)", { default: 2, rules: { validation: { min: 0, max: 72 } } }),
    int("claim_minutes", "A place to claim is held (minutes)", { default: 30, rules: { validation: { min: 5, max: 720 } } }),
    int("promoted_free_minutes", "Moved up: free to cancel until (minutes before)", { default: 60, rules: { validation: { min: 0, max: 1440 } } }),
    hhmm("quiet_from", "Quiet hours from", true),
    hhmm("quiet_to", "Quiet hours to", true),
    // ── late cancels and missed classes ──
    int("strikes_count", "Marks before a pause from booking", { default: 3, rules: { validation: { min: 1, max: 20 } } }),
    int("strikes_days", "Marks count for (days)", { default: 30, rules: { validation: { min: 1, max: 365 } } }),
    int("strikes_block_days", "Pause from booking (days)", { default: 7, rules: { validation: { min: 1, max: 90 } } }),
    // A flat fee for a membership's late cancel or missed class: off until the owner states what an empty place
    // typically costs the studio, and never more than that.
    bool("fee_on", "Flat fee for a late cancel or a missed class", false),
    money("fee_amount", "Flat fee", { default: 0, rules: { validation: { min: 0 } } }),
    money("typical_loss", "What an empty place typically costs you", { ...opt, rules: { validation: { min: 0 } } }),
    text("typical_loss_note", 140, "How you worked that out", opt),
    int("fee_waive_hours", "The fee can be waived for (hours after class)", { default: 24, rules: { validation: { min: 1, max: 168 } } }),
    flag("fee_applies", "The flat fee applies", { and: [{ eq: ["fee_on", true] }, { gt: ["fee_amount", 0] }, { lte: ["fee_amount", { coalesce: ["typical_loss", 0] }] }] }),
    // ── money by hand: a bank transfer, the studio's own till with its receipt number, a card terminal. Never cash here:
    // a till is a till's work. ──
    bool("hand_bank", "Record a bank transfer", true),
    bool("hand_till", "Record the studio's own till receipt", false),
    bool("hand_terminal", "Record a card terminal payment", false),
    // ── instructors ──
    int("settle_hours", "Corrections after class (hours)", { default: 48, rules: { validation: { min: 0, max: 336 } } }),
    // ── the door ──
    bool("kiosk_on", "Check-in tablets", false),
    // ── keep me signed in ──
    int("keep_signed_in_days", "Keep me signed in (days)", { default: 30, rules: { validation: { min: 1, max: 30 } } }),
    int("idle_days", "Signed out after idle (days)", { default: 7, rules: { validation: { min: 1, max: 7 } } }),
    ...(euSettingsColumns({ switch: "sells_eu", country: "country" }) as never[]),
  ],
  { keyField: "studio_name" },
);

export const LOCATIONS: Table = table(
  "locations",
  "Location",
  "Locations",
  [
    id,
    createdAt,
    text("name", 60, "Name", { rules: { personal: false } }),
    text("address", 200, "Address", { ...opt, rules: { personal: false } }),
    text("phone", 32, "Phone", { ...opt, rules: { personal: false, validation: { format: "phone" } } }),
    text("email", 254, "E-mail", { ...opt, rules: { personal: false, validation: { format: "email" } } }),
    text("directions", 300, "How to get there", { ...opt, rules: { personal: false } }),
    ...ownRules(),
    int("position", "Position", { default: 0 }),
    bool("active", "Open", true),
  ],
  { keyField: "name" },
);

/** Who runs or serves a location: what a manager's, a front desk's and a tablet's reach is worked out from. Owner only. */
export const LOCATION_STAFF: Table = table(
  "location_staff",
  "Staff at a location",
  "Staff at locations",
  [
    id,
    fk("location_id", "locations", "Location"),
    staffUser("user_id", "Staff member"),
    choice("as", "Works as", { manager: "Manager", desk: "Front desk", kiosk: "Check-in tablet" }),
  ],
  { unique: [["location_id", "user_id"]] },
);

export const DEVICES: Table = table(
  "devices",
  "Check-in tablet",
  "Check-in tablets",
  [
    id,
    text("name", 60, "Name", { rules: { personal: false } }),
    fk("location_id", "locations", "Location"),
    staffUser("user_id", "Signs in as", opt),
    at("last_seen_at", "Last seen", opt),
    bool("active", "In use", true),
  ],
  { keyField: "name" },
);

export const ROOMS: Table = table(
  "rooms",
  "Room",
  "Rooms",
  [
    id,
    fk("location_id", "locations", "Location"),
    text("name", 60, "Name", { rules: { personal: false } }),
    int("places", "Places", { rules: { validation: { min: 1, max: 500 } } }),
    // Members pick their reformer, bike or mat when they book.
    bool("pick_spot", "Members pick a spot", false),
    int("position", "Position", { default: 0 }),
    bool("active", "In use", true),
  ],
  { keyField: "name" },
);

/** One reformer, bike or mat of a room, where it stands. */
export const SPOTS: Table = table(
  "spots",
  "Spot",
  "Spots",
  [
    id,
    fk("room_id", "rooms", "Room"),
    fk("location_id", "locations", "Location", true, { rules: copied("room_id", "location_id") }),
    text("name", 8, "Name", { rules: { personal: false } }),
    // What keeps a spot to one booking a class: unique in its room.
    int("number", "Number", { rules: { validation: { min: 1, max: 500 } } }),
    int("row", "Row", { rules: { validation: { min: 1, max: 50 } } }),
    int("col", "Place in the row", { rules: { validation: { min: 1, max: 50 } } }),
    choice("kind", "Kind", { reformer: "Reformer", bike: "Bike", mat: "Mat", other: "Other" }, { default: "mat" }),
    bool("active", "In use", true),
  ],
  { keyField: "name", unique: [["room_id", "name"], ["room_id", "number"], ["room_id", "row", "col"]] },
);

/** Days a spot can't be used (a broken reformer). */
export const SPOT_BLOCKS: Table = table(
  "spot_blocks",
  "Spot out of order",
  "Spots out of order",
  [
    id,
    createdAt,
    fk("spot_id", "spots", "Spot"),
    fk("location_id", "locations", "Location", true, { rules: copied("spot_id", "location_id") }),
    date("from_on", "From"),
    date("until_on", "Until", { ...opt, rules: { notBefore: { column: "from_on" } } }),
    text("reason", 120, "Why", opt),
    text("made_by", 120, "By", { ...opt, rules: stampWho }),
  ],
);

/** What packs cover and prices are set for: "Reformer", "Mat, yoga and barre", "Every class". */
export const CLASS_GROUPS: Table = table(
  "class_groups",
  "Group of classes",
  "Groups of classes",
  [id, text("name", 60, "Name", { unique: true, rules: { personal: false } }), int("position", "Position", { default: 0 })],
  { keyField: "name" },
);

/** What one class costs without a pack or a membership. */
export const DROP_INS: Table = table(
  "drop_ins",
  "Single class price",
  "Single class prices",
  [
    id,
    text("name", 80, "Name", { rules: { personal: false } }),
    money("price", "Price", { rules: { validation: { min: 0.01 } } }),
    // Sold by the front desk alone (a private).
    bool("desk_only", "Sold at the desk only", false),
    int("position", "Position", { default: 0 }),
    bool("active", "On sale", true),
  ],
  { keyField: "name" },
);

/** Never a value called "children": Adminium reads that word inside a rule as a list of child tables. */
export const CLASS_KINDS = { class: "Class", kids: "Children's class", private: "Private" };

export const CLASS_TYPES: Table = table(
  "class_types",
  "Kind of class",
  "Kinds of class",
  [
    id,
    createdAt,
    text("name", 80, "Name", { rules: { personal: false } }),
    // A children's class is booked by a guardian; a private is booked by the desk. Neither is on the public timetable.
    choice("kind", "Booked as", CLASS_KINDS, { default: "class", tones: { class: "accent", kids: "info", private: "neutral" } }),
    text("level", 40, "Level", opt),
    int("minutes", "Length (minutes)", { default: 50, rules: { validation: { min: 5, max: 480 } } }),
    text("icon", 40, "Icon", opt),
    text("about", 600, "What it is", opt),
    text("bring", 200, "What to bring", opt),
    text("picture", 500, "Picture", { ...opt, semantic: "image" }),
    // What a pack or a price is for: its own group, and the wider one it is part of.
    fk("group_id", "class_groups", "Group", true),
    fk("wide_group_id", "class_groups", "Wider group", true),
    fk("drop_in_id", "drop_ins", "Single class price", true),
    // An open class anybody may come to. An empty price is not one: a class with neither is booked by nobody online.
    bool("free", "Free", false),
    // A children's class says for which ages it is: that is what keeps everybody else out of it.
    int("age_from", "From age", { ...opt, rules: { validation: { min: 0, max: 99 }, requiredWhen: { column: "kind", in: ["kids"] } } }),
    int("age_to", "To age", { ...opt, rules: { validation: { min: 0, max: 99 }, notBefore: { column: "age_from" }, requiredWhen: { column: "kind", in: ["kids"] } } }),
    int("places", "Places, when fewer than the room's", { ...opt, rules: { validation: { min: 1, max: 500 } } }),
    int("kept_for_walk_ins", "Places kept for the desk", { default: 0, rules: { validation: { min: 0, max: 100 } } }),
    bool("list_on", "Has a waiting list", true),
    ...ownRules(),
    // A private may want a day's notice where a lunchtime class wants two hours. Empty: as the studio.
    int("reminder_hours", "Reminder before class (hours)", { ...opt, rules: { validation: { min: 1, max: 72 } } }),
    int("position", "Position", { default: 0 }),
    bool("active", "Offered", true),
  ],
  { keyField: "name" },
);

export const INSTRUCTORS: Table = table(
  "instructors",
  "Instructor",
  "Instructors",
  [
    id,
    createdAt,
    text("name", 120, "Name", { rules: { personal: false } }),
    staffUser("user_id", "Adminium sign-in", { ...opt, unique: true }),
    text("teaches", 80, "Teaches", opt),
    text("bio", 600, "About", { ...opt, rules: { personal: false } }),
    text("photo", 500, "Photo", { ...opt, semantic: "image" }),
    date("since_on", "Since", opt),
    // Kept by Adminium: whether the person has set up a second factor.
    bool("second_factor", "Second factor set up", false, { rules: { secondFactor: { user: "user_id" } } }),
    // Their payee in the Earnings add-on, and its code, which a class's pay line is written under. Not what they earn.
    addOnLink("payee_id", "earnings", "payees", "Earnings payee"),
    text("payee_code", 40, "Payee code", { ...opt, unique: true }),
    // Their pay rule: its figures are read by the owner and by themself alone.
    fk("pay_rule_id", "pay_rules", "Pay rule", true),
    // Paid by payroll: their classes are counted and no line is written.
    bool("employed", "Employed (paid by payroll)", false),
    bool("self_billing", "Agreed that the studio writes their invoices", false),
    bool("small_trader", "Small trader (no VAT)", false),
    int("position", "Position", { default: 0 }),
    bool("active", "Teaching", true),
  ],
  { keyField: "name" },
);

/** Where an instructor teaches: what a location's manager reads their pay lines through. */
export const INSTRUCTOR_LOCATIONS: Table = table(
  "instructor_locations",
  "Where an instructor teaches",
  "Where instructors teach",
  [id, fk("instructor_id", "instructors", "Instructor"), fk("location_id", "locations", "Location")],
  { unique: [["instructor_id", "location_id"]] },
);

/** Who teaches what: whom a substitute is picked from. */
export const CLASS_TYPE_INSTRUCTORS: Table = table(
  "class_type_instructors",
  "Who teaches a class",
  "Who teaches what",
  [id, fk("class_type_id", "class_types", "Kind of class"), fk("instructor_id", "instructors", "Instructor")],
  { unique: [["class_type_id", "instructor_id"]] },
);

/** A pay table by heads: "1–8 people €30, 9–14 €38, from 15 €45". */
export const PAY_SCALES: Table = table("pay_scales", "Pay by heads", "Pay by heads", [id, text("name", 80, "Name", { unique: true, rules: { personal: false } })], { keyField: "name" });
export const PAY_STEPS: Table = table(
  "pay_steps",
  "Step of a pay table",
  "Steps of pay tables",
  [
    id,
    fk("scale_id", "pay_scales", "Pay by heads"),
    int("from_heads", "From (people)", { rules: { validation: { min: 0, max: 500 } } }),
    money("amount", "Pays", { rules: { validation: { min: 0 } } }),
  ],
  { unique: [["scale_id", "from_heads"]] },
);

/**
 * How an instructor is paid for a class: a base, so much a head above a number of people, a bonus from a number of
 * people, or a step of a pay table. Several instructors may share one. Read by the owner and by whoever is paid by it.
 */
export const PAY_RULES: Table = table(
  "pay_rules",
  "Pay rule",
  "Pay rules",
  [
    id,
    text("name", 80, "Name", { unique: true, rules: { personal: false } }),
    choice("basis", "Paid", { base: "Base, and by heads", scale: "By a pay table" }, { default: "base" }),
    money("base", "Base", { default: 0, rules: { validation: { min: 0 } } }),
    money("per_head", "For each person", { default: 0, rules: { validation: { min: 0 } } }),
    int("above", "Counted above (people)", { default: 0, rules: { validation: { min: 0, max: 500 } } }),
    money("bonus", "Bonus", { default: 0, rules: { validation: { min: 0 } } }),
    int("bonus_from", "Bonus from (people)", { ...opt, rules: { validation: { min: 1, max: 500 } } }),
    fk("scale_id", "pay_scales", "Pay by heads", true, { rules: { requiredWhen: { column: "basis", in: ["scale"] } } }),
  ],
  { keyField: "name" },
);

/** The house rules, a version at a time: a published one is never changed, the next one replaces it. */
export const HOUSE_RULES: Table = table(
  "house_rules",
  "House rules",
  "House rules",
  [
    id,
    createdAt,
    int("version", "Version", { unique: true, rules: { validation: { min: 1 } } }),
    longText("body", "Text"),
    choice("state", "Status", { draft: "Draft", current: "Current", replaced: "Replaced" }, { default: "draft", tones: { draft: "neutral", current: "pos", replaced: "neutral" } }),
    at("published_at", "Published", { ...opt, rules: stampNow("state", ["current"]) }),
  ],
  { keyField: "version" },
);

export const STUDIO_TABLES: Table[] = [
  SETTINGS,
  LOCATIONS,
  LOCATION_STAFF,
  DEVICES,
  ROOMS,
  SPOTS,
  SPOT_BLOCKS,
  CLASS_GROUPS,
  DROP_INS,
  CLASS_TYPES,
  INSTRUCTORS,
  INSTRUCTOR_LOCATIONS,
  CLASS_TYPE_INSTRUCTORS,
  PAY_SCALES,
  PAY_STEPS,
  PAY_RULES,
  HOUSE_RULES,
];
