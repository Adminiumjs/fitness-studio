/**
 * The sample studio as an address asks for it: `?as=lena` signs in as a person of the sample, `?now=2026-10-15T17:05` moves
 * the clock (on the studio's wall), `?for=paula` books for a child, `?profile=uk` puts another country's rules on the
 * page, `?look=soft` wears a built-in look, `?wear=<folder>` a skin package served there, `?offline` answers nothing. For looking at a screen; only the sample build carries it.
 */
import type { Studio } from "../data/port.ts";
import { SampleWorld } from "../data/sample-world.ts";
import { SAMPLE_ZONE } from "../data/sample.ts";
import { instantIn } from "../i18n/format.ts";
import { SKIN } from "../skin/kit.tsx";
import { app } from "../state/app.ts";

export function openSample(ask: URLSearchParams): SampleWorld {
  const now = ask.get("now");
  const profile = ask.get("profile") as Studio["profile"] | null;
  const look = ask.get("look") as Studio["look"] | null;
  const world = new SampleWorld({
    as: ask.get("as"), offline: ask.has("offline"),
    ...(now === null ? {} : { now: instantIn(now.slice(0, 10), now.slice(11, 16), SAMPLE_ZONE) }),
    ...(profile === null ? {} : { profile }),
    ...(look === null ? {} : { look }),
  });
  app.set({ forId: ask.get("for") });
  (window as unknown as { world?: SampleWorld }).world = world;
  return world;
}

/** Wears the skin package of a folder on this very page's origin, with its files' digests made here as Adminium makes them. */
export async function wearSample(base: string): Promise<void> {
  const digest = async (path: string) => {
    const bytes = await (await fetch(`${base}${path}`)).arrayBuffer();
    return `sha256-${btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))))}`;
  };
  const manifest = (await (await fetch(`${base}manifest.json`)).json()) as { key: string; version: string; addOn: { skin: { of: { contract: string }; data: string; assets: string[] } } };
  const { of, data, assets } = manifest.addOn.skin;
  const files = Object.fromEntries(await Promise.all(assets.map(async (path) => [path, await digest(path)] as const)));
  await SKIN.boot({ key: manifest.key, version: manifest.version, contract: of.contract, kit: "1.1", base, files, data: { path: data, integrity: await digest(data) } });
}
