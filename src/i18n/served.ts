/**
 * The words people changed on the Adminium this page runs on, over the app's own.
 *
 * Once somebody changed a word, the side's config names where the changed ones are: `translations: { v, base }`, read at
 * `<base><part>/<tag>.json?v=<v>`. The staff side is served `staff` and `shared`, the member side `customer` and `shared`.
 * Nothing named (no change, an older server, the demo, a key built in): nothing is asked, and the app's own words stand.
 * They stand too when the server gives no answer, or none in time. Each part is asked once a page and language.
 */
export type Side = "staff" | "customer";
const PARTS: Record<Side, readonly string[]> = { staff: ["staff", "shared"], customer: ["customer", "shared"] };
/** How long the page waits for them before it opens with its own. */
const WAIT_MS = 3000;

let from: { base: string; v: string; side: Side } | null = null;

const record = (value: unknown): Record<string, unknown> => (value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/** Reads `translations` from a side's config document, at the start and before a word is loaded. */
export function setServedWords(doc: unknown, side: Side): void {
  const { base, v } = record(record(doc)["translations"]);
  from = typeof base === "string" && base !== "" ? { base: base.endsWith("/") ? base : `${base}/`, v: typeof v === "number" ? `?v=${String(v)}` : "", side } : null;
}

/** What people wrote in one language for this side, by the app's keys; empty when nothing was. */
export async function changedWords(tag: string, doFetch: typeof fetch = fetch): Promise<Record<string, string>> {
  if (from === null) return {};
  const { base, v, side } = from;
  const read = async (part: string): Promise<Record<string, string>> => {
    try {
      const res = await doFetch(`${base}${part}/${encodeURIComponent(tag)}.json${v}`, { credentials: "same-origin", signal: AbortSignal.timeout(WAIT_MS) });
      return res.ok ? (Object.fromEntries(Object.entries(record(await res.json())).filter((e) => typeof e[1] === "string")) as Record<string, string>) : {};
    } catch {
      return {};
    }
  };
  return Object.assign({}, ...(await Promise.all(PARTS[side].map(read)))) as Record<string, string>;
}
