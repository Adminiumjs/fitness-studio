/**
 * Rows as the studio's public reads answer them (`src/manifest/public.ts`), read into what the screens draw. Both
 * sources use it: a live install's rows, and the sample's rows in the same shape.
 */
import { LOOKS, type ClassType, type Closure, type DropIn, type House, type Instructor, type LegalProfile, type Location, type Look, type PackProduct, type Plan, type Room, type Session, type SpotKind, type Studio } from "./port.ts";

export type Row = Record<string, unknown>;

export const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : typeof v === "number" ? String(v) : null);
export const num = (v: unknown): number | null => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
/** A yes: MySQL and SQLite say 1. */
export const yes = (v: unknown): boolean => v === true || v === 1 || v === "1";
export const idOf = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : String(v));
const id = (row: Row): string => String(row["id"]);
const by = (column: string) => (a: Row, b: Row) => (num(a[column]) ?? 0) - (num(b[column]) ?? 0);

/**
 * A picture's address: a file kept in Adminium has one only its client can build, so whoever reads a live install says how.
 * An address somebody typed (a link, from before pictures were uploaded) is used as it is.
 */
export type PictureOf = (table: "settings" | "class_types" | "instructors", row: Row, column: string) => string | null;
export const typedPicture: PictureOf = (_table, row, column) => { const v = str(row[column]); return v !== null && /^https:\/\//i.test(v) ? v : null; };

const PROFILES: readonly LegalProfile[] = ["de", "uk", "us", "other"];

export function studioOf(row: Row, zone: string, currency: string | null, pictureOf: PictureOf = typedPicture): Studio {
  const feeOn = yes(row["fee_applies"]);
  const from = str(row["quiet_from"]);
  const to = str(row["quiet_to"]);
  return {
    name: str(row["studio_name"]) ?? "",
    mark: str(row["mark"]),
    tagline: str(row["tagline"]),
    address: str(row["address"]),
    email: str(row["email"]),
    phone: str(row["phone"]),
    logo: pictureOf("settings", row, "logo"),
    accent: str(row["accent"]),
    look: LOOKS.find((l): l is Look => l === row["look"]) ?? "tempo",
    announcement: str(row["announcement"]),
    currency: str(row["currency"]) ?? currency ?? "EUR",
    zone,
    vatRate: num(row["vat_rate"]) ?? 0,
    profile: PROFILES.find((p) => p === row["legal_profile"]) ?? "other",
    consentAge: num(row["consent_age"]) ?? 16,
    cancelHours: num(row["cancel_hours"]) ?? 0,
    strikes: { count: num(row["strikes_count"]) ?? 0, days: num(row["strikes_days"]) ?? 0, blockDays: num(row["strikes_block_days"]) ?? 0 },
    fee: feeOn ? num(row["fee_amount"]) : null,
    quiet: from !== null && to !== null ? { from, to } : null,
  };
}

const SPOT_KINDS: readonly SpotKind[] = ["reformer", "bike", "mat", "other"];
export const spotKindOf = (v: unknown): SpotKind => SPOT_KINDS.find((k) => k === v) ?? "other";

export function houseOf(rows: { locations: Row[]; rooms: Row[]; spots: Row[]; class_types: Row[]; drop_ins: Row[]; instructors: Row[]; closures: Row[] }, pictureOf: PictureOf = typedPicture): House {
  const locations: Location[] = [...rows.locations].sort(by("position")).map((r) => ({ id: id(r), name: str(r["name"]) ?? "", address: str(r["address"]), phone: str(r["phone"]), email: str(r["email"]), directions: str(r["directions"]) }));
  const rooms: Room[] = [...rows.rooms].sort(by("position")).map((r) => {
    const spot = rows.spots.find((s) => idOf(s["room_id"]) === id(r));
    return { id: id(r), locationId: String(r["location_id"]), name: str(r["name"]) ?? "", pickSpot: yes(r["pick_spot"]), spotKind: spot === undefined ? null : spotKindOf(spot["kind"]) };
  });
  const price = new Map(rows.drop_ins.map((d) => [id(d), { name: str(d["name"]) ?? "", price: num(d["price"]) ?? 0 }]));
  const types: ClassType[] = [...rows.class_types]
    .filter((r) => r["kind"] !== "private")
    .sort(by("position"))
    .map((r) => ({
      id: id(r),
      name: str(r["name"]) ?? "",
      kind: r["kind"] === "kids" ? ("kids" as const) : ("class" as const),
      level: str(r["level"]),
      minutes: num(r["minutes"]) ?? 0,
      icon: str(r["icon"]),
      picture: pictureOf("class_types", r, "picture"),
      about: str(r["about"]),
      bring: str(r["bring"]),
      ageFrom: num(r["age_from"]),
      ageTo: num(r["age_to"]),
      dropIn: price.get(idOf(r["drop_in_id"]) ?? "") ?? null,
    }));
  const instructors: Instructor[] = [...rows.instructors].sort(by("position")).map((r) => ({ id: id(r), name: str(r["name"]) ?? "", teaches: str(r["teaches"]), bio: str(r["bio"]), photo: pictureOf("instructors", r, "photo") }));
  const closures: Closure[] = rows.closures.map((r) => ({ locationId: idOf(r["location_id"]), from: String(r["from_on"]).slice(0, 10), to: String(r["to_on"]).slice(0, 10), reason: str(r["reason"]) ?? "" }));
  return { locations, rooms, types, instructors, closures };
}

/**
 * Places a member can still book online: the room's, and the smaller number kept for online bookings. A place offered to
 * somebody on the waiting list is not free. Adminium judges again when the booking is made.
 */
export const placesLeft = (n: { places: number; online: number; booked: number; bookedOnline: number; offered: number }): number => Math.max(0, Math.min(n.online - n.bookedOnline, n.places - n.booked) - n.offered);

export function sessionOf(r: Row): Session {
  const places = num(r["places"]) ?? 0;
  const booked = num(r["booked"]) ?? 0;
  // Where members pick a spot, one that is out of order that day is no free place.
  const stand = Math.min(places, num(r["usable"]) ?? places);
  const state = r["state"];
  return {
    id: id(r),
    typeId: String(r["class_type_id"]),
    title: str(r["title"]) ?? "",
    locationId: String(r["location_id"]),
    roomId: String(r["room_id"]),
    instructorId: idOf(r["instructor_id"]),
    sub: yes(r["substitute"]),
    startsAt: String(r["starts_at"]),
    endsAt: String(r["ends_at"]),
    state: state === "cancelled" ? "cancelled" : state === "planned" ? "planned" : "taught",
    places,
    free: placesLeft({ places: stand, online: num(r["online_places"]) ?? places, booked, bookedOnline: num(r["booked_online"]) ?? booked, offered: num(r["offered"]) ?? 0 }),
    waiting: num(r["waiting"]) ?? 0,
    listOn: yes(r["list_on"]),
    opensAt: str(r["opens_at"]),
    membersOpenAt: str(r["members_open_at"]),
    cancelUntil: str(r["cancel_until"]),
    listCutoffAt: str(r["list_cutoff_at"]),
  };
}

const PERIODS = ["day", "week", "month", "year"] as const;

export function plansOf(rows: { membership_plans: Row[]; plan_class_types: Row[]; plan_locations: Row[] }): Plan[] {
  const under = (list: Row[], column: string, planId: string) => list.filter((r) => idOf(r["plan_id"]) === planId).map((r) => String(r[column]));
  return [...rows.membership_plans].sort(by("sort")).map((r) => ({
    id: id(r),
    name: str(r["name"]) ?? "",
    description: str(r["description"]),
    price: num(r["price"]) ?? 0,
    period: PERIODS.find((p) => p === r["period"]) ?? "month",
    every: num(r["period_count"]) ?? 1,
    joiningFee: num(r["joining_fee"]) || null,
    minimum: num(r["minimum_periods"]) || null,
    minimumTotal: num(r["minimum_periods"]) ? num(r["minimum_total"]) : null,
    perWeek: num(r["per_week"]) || null,
    perMonth: num(r["per_month"]) || null,
    covers: r["covers"] === "chosen" ? under(rows.plan_class_types, "class_type_id", id(r)) : null,
    locations: yes(r["everywhere"]) ? null : under(rows.plan_locations, "location_id", id(r)),
    guardiansOnly: yes(r["guardians_only"]),
    pause: yes(r["pause_on"])
      ? { perYear: num(r["pauses_a_year"]) ?? 1, min: num(r["pause_min_periods"]) ?? 1, max: num(r["pause_max_periods"]) ?? 1, noticeDays: num(r["pause_notice_days"]) ?? 0, fee: num(r["pause_fee"]) || null, movesTerm: yes(r["pause_moves_term"]) }
      : null,
  }));
}

/** The locations a pack is good at, by their numbers with commas; null: at every one. */
export const placesIn = (r: Row): string[] | null => (yes(r["everywhere"]) ? null : (str(r["only_at"]) ?? "").split(",").map((x) => x.trim()).filter((x) => x !== ""));

export function packsOf(rows: { pack_products: Row[]; class_groups: Row[]; class_types: Row[] }): PackProduct[] {
  const nameOf = (list: Row[], key: unknown) => str(list.find((g) => id(g) === idOf(key))?.["name"]);
  // A group with every class of the timetable in it is said as that, whatever the studio calls it; any other by its name.
  const inside = (group: unknown) => (k: Row) => [idOf(k["group_id"]), idOf(k["wide_group_id"])].includes(idOf(group));
  const classes = rows.class_types.filter((k) => k["kind"] === "class");
  const groupOf = (key: unknown) => (classes.length > 0 && classes.every(inside(key)) ? null : (nameOf(rows.class_groups, key) ?? ""));
  return [...rows.pack_products].sort(by("position")).map((r) => ({
    id: id(r),
    name: str(r["name"]) ?? "",
    description: str(r["description"]),
    price: num(r["price"]) ?? 0,
    classes: num(r["classes"]) ?? 0,
    validDays: num(r["valid_days"]) ?? 0,
    covers: r["covers"] === "item" ? nameOf(rows.class_types, r["class_type_id"]) : groupOf(r["group_id"]),
    locations: placesIn(r),
    intro: yes(r["intro"]),
  }));
}

export const dropInsOf = (rows: Row[]): DropIn[] => [...rows].sort(by("position")).map((r) => ({ id: id(r), name: str(r["name"]) ?? "", price: num(r["price"]) ?? 0, deskOnly: yes(r["desk_only"]) }));

/** Where Offers says a pack came from when this studio sold it: another app's sale in the same Offers can bear the same number. */
export const PACK_SALE = /(^|[:._])fitness[:_]order_lines$/;
