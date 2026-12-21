/**
 * The sample studio's staff side as an address asks for it: `?side=staff&as=mia` signs in as somebody who works there
 * (`katrin`, `jonas`, `mia`, `emre`, `anna`, `kiosk-o` …), `?now=2026-10-15T17:05` moves the clock (on the studio's wall),
 * `?waits` shuts every door a live install does not have yet, `?offline` answers nothing. For looking at a screen; only the
 * sample build carries it.
 */
import { SAMPLE_ZONE } from "../data/sample.ts";
import { instantIn } from "../i18n/format.ts";
import { STAFF_DOOR_IDS } from "../staff/desk.ts";
import { sampleStaff } from "../staff/sample.ts";
import { staff } from "../staff/state.ts";

export function openStaffSample(ask: URLSearchParams): void {
  const now = ask.get("now");
  staff.set({
    port: sampleStaff(ask.get("as") ?? undefined, {
      offline: ask.has("offline"), secondFactorNeeded: ask.has("factor"), ...(ask.has("waits") ? { without: STAFF_DOOR_IDS } : {}),
      ...(now === null ? {} : { now: Date.parse(instantIn(now.slice(0, 10), now.slice(11, 16), SAMPLE_ZONE)) }),
    }),
  });
}
