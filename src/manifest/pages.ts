/**
 * The app's pages in the dashboard: plain pages over the tables, for what the studio's own screens do not cover yet.
 */
import { l, titles } from "./labels.ts";

export const NAV_GROUPS = [
  { key: "timetable", label: l("Timetable"), order: 1 },
  { key: "members", label: l("Members"), order: 2 },
  { key: "money", label: l("Money"), order: 3 },
  { key: "studio", label: l("The studio"), order: 4 },
];

type Field = Record<string, unknown>;
const f = (column: string, control?: string): Field => ({ column, ...(control === undefined ? {} : { control }) });
const title = (column: string): Field => ({ column, control: "title", span: 2 });
const wide = (column: string): Field => ({ column, control: "textarea", span: 2 });
const toggle = (column: string): Field => f(column, "toggle-row");
const image = (column: string) => f(column, "image");
const ref = (column: string) => f(column, "reference");
const sel = (column: string) => f(column, "select");
const when = (column: string) => f(column, "datetime");
const day = (column: string) => f(column, "date");
const num = (column: string) => f(column, "number");
const cash = (column: string) => f(column, "currency");

interface PageSpec {
  ref: string;
  template: string;
  title: string;
  group: string;
  icon: string;
  order: number;
  table: string;
  config: Record<string, unknown>;
}
const form = (...sections: Field[][]) => ({ form: { v: 2, sections: sections.map((fields, i) => ({ id: `s${String(i + 1)}`, fields })) } });
const page = (ref: string, titleText: string, group: string, icon: string, order: number, table: string, fields: Field[], more: Partial<PageSpec> = {}): PageSpec => ({
  ref: `fit-${ref}`,
  template: "page-crud",
  title: titleText,
  group,
  icon,
  order,
  table,
  config: form(fields),
  ...more,
});

const SESSION_FIELDS = [ref("class_type_id"), ref("room_id"), ref("instructor_id"), when("starts_at"), when("ends_at"), num("places"), num("online_places"), sel("state"), wide("change_note")];

const SPECS: PageSpec[] = [
  page("classes", "Classes", "timetable", "calendar", 1, "sessions", SESSION_FIELDS, {
    template: "page-calendar",
    config: { ...form(SESSION_FIELDS), calendar: { start: "starts_at", title: "title", category: "location_id" } },
  }),
  page("weekly", "Weekly classes", "timetable", "repeat", 2, "timetable_slots", [ref("class_type_id"), ref("room_id"), ref("instructor_id"), sel("weekday"), f("starts"), num("minutes"), num("places"), num("online_places"), day("from_on"), day("until_on"), toggle("active")]),
  page("closures", "Closures", "timetable", "calendar-x", 3, "closures", [title("reason"), ref("location_id"), day("from_on"), day("to_on"), toggle("active")]),
  page("not-made", "Classes not made", "timetable", "triangle-alert", 4, "slot_refusals", [ref("slot_id"), day("slot_on"), sel("reason"), f("detail"), toggle("seen")]),
  page("bookings", "Bookings", "members", "ticket", 1, "bookings", [ref("session_id"), ref("person_id"), ref("booked_by_id"), sel("way"), ref("spot_id"), sel("state"), toggle("excused")]),
  page("waiting", "Waiting lists", "members", "list-ordered", 2, "waiting_list", [ref("session_id"), ref("person_id"), num("priority"), sel("state")]),
  page("people", "People", "members", "users", 3, "people", [title("name"), f("email", "email"), f("phone"), day("born_on"), ref("home_location_id"), sel("state"), when("blocked_until")]),
  page("guardians", "Guardian links", "members", "shield", 4, "guardian_links", [ref("guardian_id"), ref("child_id"), sel("state"), sel("started_by"), when("desk_confirmed_at"), f("desk_check")]),
  page("notes", "Notes", "members", "sticky-note", 5, "notes", [ref("person_id"), wide("body")]),
  page("marks", "Marks", "members", "flag", 6, "strikes", [ref("person_id"), ref("booking_id"), sel("kind"), when("waived_at")]),
  page("memberships", "Memberships", "money", "badge-check", 1, "memberships", [ref("person_id"), ref("payer_id"), ref("plan_id"), sel("status"), day("paid_through"), wide("staff_note")]),
  page("orders", "Orders", "money", "shopping-bag", 2, "orders", [ref("person_id"), ref("location_id"), sel("channel"), sel("state")]),
  page("payments", "Payments", "money", "credit-card", 3, "payments", [cash("amount"), sel("method"), f("till_receipt"), when("paid_at"), ref("order_id"), ref("booking_id"), f("counts_for")]),
  page("fees", "Flat fees", "money", "receipt", 4, "fees", [ref("booking_id"), ref("payer_id"), cash("amount"), sel("state")]),
  page("owed", "Owed", "money", "undo-2", 5, "owed", [ref("person_id"), ref("period_id"), ref("order_id"), cash("had"), cash("bank_charge"), sel("state")]),
  page("withdrawals", "Withdrawals", "money", "rotate-ccw", 6, "withdrawals", [ref("order_id"), when("received_at"), when("refund_by"), cash("kept"), cash("refund"), sel("state")]),
  page("withdrawal-notices", "Withdrawals sent by form", "money", "file-pen", 10, "withdrawal_notices", [f("name"), f("order_ref"), f("email", "email"), when("received_at"), ref("order_id"), toggle("checked"), wide("staff_note")]),
  page("plans", "Membership plans", "money", "badge-percent", 7, "membership_plans", [title("name"), wide("description"), cash("price"), sel("period"), cash("joining_fee"), num("minimum_periods"), sel("covers"), toggle("everywhere"), num("per_week"), num("per_month"), toggle("pause_on"), num("pauses_a_year"), num("pause_max_periods"), num("pause_notice_days"), cash("pause_fee"), toggle("active")]),
  page("packs", "Packs", "money", "layers", 8, "pack_products", [title("name"), wide("description"), cash("price"), num("classes"), num("valid_days"), sel("covers"), ref("class_type_id"), ref("group_id"), toggle("everywhere"), toggle("intro"), toggle("active")]),
  page("prices", "Single class prices", "money", "tag", 9, "drop_ins", [title("name"), cash("price"), toggle("desk_only"), toggle("active")]),
  page("locations", "Locations", "studio", "map-pin", 1, "locations", [title("name"), f("address"), f("phone"), f("email", "email"), wide("directions"), num("cancel_hours"), num("list_cutoff_hours"), num("open_days"), toggle("active")]),
  page("location-staff", "Staff at locations", "studio", "id-card", 2, "location_staff", [ref("location_id"), f("user_id"), sel("as")]),
  page("rooms", "Rooms", "studio", "door-open", 3, "rooms", [title("name"), ref("location_id"), num("places"), toggle("pick_spot"), toggle("active")]),
  page("class-types", "Kinds of class", "studio", "dumbbell", 4, "class_types", [title("name"), sel("kind"), f("level"), num("minutes"), wide("about"), wide("bring"), image("picture"), ref("group_id"), ref("wide_group_id"), ref("drop_in_id"), toggle("free"), num("age_from"), num("age_to"), num("kept_for_walk_ins"), num("reminder_hours"), toggle("list_on"), toggle("active")]),
  page("instructors", "Instructors", "studio", "user-round", 5, "instructors", [title("name"), f("user_id"), f("teaches"), wide("bio"), image("photo"), f("payee_code"), ref("pay_rule_id"), toggle("employed"), toggle("self_billing"), toggle("small_trader"), toggle("active")]),
  page("pay-rules", "Pay rules", "studio", "coins", 6, "pay_rules", [title("name"), sel("basis"), cash("base"), cash("per_head"), num("above"), cash("bonus"), num("bonus_from"), ref("scale_id")]),
  page("house-rules", "House rules", "studio", "scroll-text", 7, "house_rules", [num("version"), sel("state"), wide("body")]),
  page("tablets", "Check-in tablets", "studio", "tablet", 8, "devices", [title("name"), ref("location_id"), f("user_id"), toggle("active")]),
  page("mail", "E-mails", "studio", "mail", 9, "outbox", [sel("kind"), ref("person_id"), f("to_address"), sel("status"), when("due_at"), when("sent_at"), f("error")]),
  page("settings", "Studio settings", "studio", "settings", 10, "settings", [
    title("studio_name"), image("logo"), f("legal_name"), f("address"), f("country"), f("email"), f("phone"), f("currency"), num("vat_rate"), sel("legal_profile"), num("consent_age"),
    sel("opening"), num("open_days"), sel("release_day"), f("release_time"), num("members_earlier_hours"), num("weeks_ahead"), num("cancel_hours"), num("reminder_hours"), toggle("follow_up_on"), num("list_cutoff_hours"), num("claim_minutes"),
    num("strikes_count"), num("strikes_days"), num("strikes_block_days"), toggle("fee_on"), cash("fee_amount"), cash("typical_loss"), toggle("hand_bank"), toggle("hand_till"), toggle("hand_terminal"), toggle("kiosk_on"),
  ]),
];

export const pages = (): unknown[] =>
  SPECS.map((spec) => ({
    ref: spec.ref,
    template: spec.template,
    title: { key: `mft.${spec.ref.replaceAll("-", ".")}`, fallback: spec.title },
    titles: titles(spec.title),
    nav: { group: spec.group, icon: spec.icon, order: spec.order },
    bindings: { rows: spec.table },
    config: spec.config,
  }));

export const PAGE_TABLES: Record<string, string> = Object.fromEntries(SPECS.map((spec) => [spec.ref, spec.table]));
