/** A member on a real server: signed in by the code Adminium mails, as the studio's own page does it. */
import { createPublicClient, type PublicClient } from "@adminiumjs/public-client";

import { liveSource } from "../data/live.ts";
import type { MemberPort } from "../data/port.ts";
import { rawCalls } from "../data/raw.ts";
import { KEY } from "../manifest/build.ts";
import { Caller, ok, until, type Server } from "./contract-harness.ts";

export interface Mail { subject: string; text: string; html: string; to: string[] }
/** Everything the test mail server took. */
export const inbox = async (server: Server): Promise<Mail[]> => {
  const list = (await (await fetch(`${server.sink}/messages`)).json()) as (Omit<Mail, "to"> & { to: unknown })[];
  return list.map((m) => ({ ...m, to: (Array.isArray(m.to) ? m.to : [m.to]).map((t) => (typeof t === "string" ? t : JSON.stringify(t))) }));
};
export const mailsTo = async (server: Server, email: string): Promise<Mail[]> => (await inbox(server)).filter((m) => m.to.some((t) => t.toLowerCase().includes(email.toLowerCase())));

/**
 * The page's own door, as a visitor's browser holds it. With `rehearser`, the tab of somebody who manages payments and
 * walks the studio's own checkout with the demo service: what they buy is a test, and its mails come to them.
 */
export async function memberPage(server: Server, rehearser?: Caller): Promise<{ port: MemberPort; client: PublicClient }> {
  const doc = ok(await (rehearser ?? new Caller(server.base)).get<{ publishableKey: string; rehearsal?: { csrfToken: string } }>(`/apps/${KEY}/customer/surface-config.json`));
  if (rehearser !== undefined && doc.rehearsal === undefined) throw new Error("nobody rehearses: the page got no token for it");
  const kept = new Map<string, string>();
  const asPage = {
    baseUrl: server.base,
    publishableKey: doc.publishableKey,
    humanCheck: { claim: true },
    deviceStore: { get: (k: string) => kept.get(k) ?? null, set: (k: string, v: string) => void kept.set(k, v), remove: (k: string) => void kept.delete(k) },
    fetch: ((url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      headers.set("origin", server.base);
      for (const [k, v] of Object.entries(rehearser?.sessionHeaders(init.method ?? "GET") ?? {})) headers.set(k, v);
      return fetch(url, { ...init, headers });
    }) as typeof fetch,
  };
  const client = createPublicClient(asPage as never)!;
  return { client, port: liveSource(client, rawCalls({ ...asPage, client } as never), { zone: "Europe/Berlin", offsetMs: 0, currency: "EUR" }) };
}

/** Signed in with the six digits from the mail. */
export async function signedIn(server: Server, email: string, lang: string, rehearser?: Caller): Promise<{ port: MemberPort; client: PublicClient }> {
  const { port, client } = await memberPage(server, rehearser);
  const before = (await mailsTo(server, email)).length;
  await port.sendCode(email, lang);
  const letter = await until(async () => (await mailsTo(server, email)).slice(before).find((m) => /\b\d{3}\s?\d{3}\b/.test(m.text)), `the sign-in code for ${email}`, 60_000, 500);
  await port.checkCode(email, /\b(\d{3}\s?\d{3})\b/.exec(letter.text)![1]!, false);
  return { port, client };
}

/** Finish a membership's sign-up on Adminium's demo service with a card that works, as whoever rehearses. */
export async function joinOnDemo(server: Server, staff: Caller, url: string): Promise<void> {
  const signup = new URL(url, server.base).pathname.split("/").filter((p) => p !== "").at(-1)!;
  const res = await fetch(`${server.base}/pay/api/demo/membership/${signup}`, { method: "POST", headers: { origin: server.base, "content-type": "application/json", ...staff.sessionHeaders("POST") }, body: JSON.stringify({ action: "succeeds" }) });
  if (res.status !== 200) throw new Error(`the demo sign-up at ${url}: ${String(res.status)} ${(await res.text()).slice(0, 400)}`);
}
