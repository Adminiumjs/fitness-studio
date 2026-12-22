import { describe, expect, it } from "vitest";

import { rawCalls } from "./raw.ts";

describe("a call the client has no word for", () => {
  const sent = async (more: { csrfToken?: string }) => {
    let headers: Record<string, string> = {};
    const fetch = async (_: unknown, init?: RequestInit) => { headers = init?.headers as Record<string, string>; return new Response("{}", { status: 200 }); };
    await rawCalls({ baseUrl: "https://studio.example/", publishableKey: "pk", client: { session: () => null }, fetch: fetch as typeof globalThis.fetch, ...more }).send("POST", "/public/x", { body: {} });
    return headers;
  };
  it("carries the token of whoever rehearses under the name Adminium reads, and none for anybody else", async () => {
    expect((await sent({ csrfToken: "t" }))["x-adminium-csrf"]).toBe("t");
    expect(Object.keys(await sent({}))).not.toContain("x-adminium-csrf");
  });
});
