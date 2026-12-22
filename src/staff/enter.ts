/** Somebody comes in on the staff side: the studio's name and the locations they work at, for the frame around the screens. */
import { placesOf } from "./facts.ts";
import type { StaffPort } from "./port.ts";
import { staff } from "./state.ts";

/** Without them the frame stands and says less. A tablet has no frame. */
export async function enter(port: StaffPort): Promise<void> {
  if (port.me().role === "kiosk") return;
  await Promise.all([
    port.rows("settings").then((rows) => staff.set({ studio: String(rows[0]?.["studio_name"] ?? "") })),
    placesOf(port).then((places) => staff.set({ places, place: places.length > 1 ? null : (places[0]?.id ?? null) })),
  ]).catch(() => undefined);
}
