/**
 * The pass at the door. Each booking has a code only its person is given, near its time, and nobody on the staff reads.
 * Read at the desk or on the tablet, Adminium says whether they may come in now, or why not. The tablet lets people in
 * at the location it is listed at (`location_staff`), greets by a first name, and names nobody it turns away.
 */
import { setting } from "./columns.ts";
import { KIOSK } from "./role-keys.ts";

export const LOOK_UP = {
  table: "bookings",
  code: "pass_code",
  person: { column: "person_id", name: "name", email: "email" },
  starts: "starts_at",
  ends: "ends_at",
  opens: { minutes: 60, setting: setting("pass_minutes") },
  place: { column: "location_id", name: "name" },
  state: { column: "state", good: ["booked"], in: "attended", at: "came_at" },
  show: ["title", "spot_id", "starts_at", "session_id", "way", "promoted"],
  signed: { table: "rule_signatures", person: "person_id", of: "rules_id", where: [{ column: "state", in: ["current"] }] },
  // Typed on a screen anybody walks up to, an address is anybody's: the tablet stands where the desk can see it.
  screen: { key: KIOSK, show: ["title", "spot_number", "starts_at"], set: { came_by: "kiosk" }, address: true, signs: { name: "typed_name", set: { where: "kiosk" } } },
};

/** The tablet's own key: good only while somebody of the tablets' role is signed in on it, and tablets are switched on. */
export const PUBLIC_KEYS = { [KIOSK]: { requiresStaff: { role: KIOSK }, enabledBy: { table: "settings", column: "kiosk_on" } } };
