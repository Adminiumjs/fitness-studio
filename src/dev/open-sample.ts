/**
 * The sample studio as an address asks for it: `?as=lena` signs in as a person of the sample, `?now=2026-10-15T17:05` moves
 * the clock (on the studio's wall), `?for=paula` books for a child, `?profile=uk` puts another country's rules on the
 * page, `?offline` answers nothing. For looking at a screen; only the sample build carries it.
 */
import type { Studio } from "../data/port.ts";
import { SampleWorld } from "../data/sample-world.ts";
import { SAMPLE_ZONE } from "../data/sample.ts";
import { instantIn } from "../i18n/format.ts";
import { app } from "../state/app.ts";

export function openSample(ask: URLSearchParams): SampleWorld {
  const now = ask.get("now");
  const profile = ask.get("profile") as Studio["profile"] | null;
  const world = new SampleWorld({
    as: ask.get("as"), offline: ask.has("offline"),
    ...(now === null ? {} : { now: instantIn(now.slice(0, 10), now.slice(11, 16), SAMPLE_ZONE) }),
    ...(profile === null ? {} : { profile }),
  });
  app.set({ forId: ask.get("for") });
  (window as unknown as { world?: SampleWorld }).world = world;
  return world;
}
