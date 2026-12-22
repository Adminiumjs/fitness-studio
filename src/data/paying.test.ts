/** Who may delete their account: nobody a payment service still charges, for themselves or a child, and nothing is sent for them. */
import { createPublicClient, type PublicMembership } from "@adminiumjs/public-client";
import { describe, expect, it } from "vitest";

import { liveSource, termEnd } from "./live.ts";
import { payingRefused, PayingUnread, StillPaying, stillPaying } from "./paying.ts";
import type { Plan } from "./port.ts";

const TODAY = "2026-10-15";
const at = (day: string) => `${day}T08:00:00.000Z`;
const member = (more: Partial<PublicMembership>): PublicMembership => ({
  id: "m1", for: null, paidByOther: false, status: "active", current: true, plan: "1", nextPlan: null, quantity: 1, way: "provider", paidThrough: at("2026-11-01"), renewsAt: at("2026-11-01"),
  trialEndsAt: null, endsAt: null, startedAt: at("2026-10-01"), startsAt: null, service: "stripe", graceEndsAt: null, pausesAt: null, cancelTakesAt: null, actions: ["cancel", "manage"], ...more,
});
const cancelled = (more: Partial<PublicMembership> = {}) => member({ status: "cancelling", renewsAt: null, endsAt: at("2026-11-01"), actions: ["undo-cancel", "manage"], ...more });
const plan = (more: Partial<Plan>): Plan => ({ id: "1", name: "Unlimited", minimum: null, every: 1, period: "month", pause: null, ...more }) as Plan;
const judged = (held: PublicMembership[], plans: Plan[] = [plan({})]) => stillPaying(held, { plan: (id) => plans.find((p) => p.id === id), termEnd, day: (m) => m.slice(0, 10), today: TODAY });

describe("whether somebody still pays", () => {
  it("one that runs is cancelled first, their own or a child's", () => {
    expect(judged([member({})])).toEqual({ reason: "running", until: null });
    expect(judged([member({ for: "child-1" })])).toEqual({ reason: "running", until: null });
    for (const status of ["past_due", "paused", "scheduled"] as const) expect(judged([member({ status })])).toEqual({ reason: "running", until: null });
    expect(judged([member({ way: "link", service: null })])).toEqual({ reason: "running", until: null });
  });
  it("one cancelled within its minimum term is charged until that is over", () => {
    expect(judged([cancelled()], [plan({ minimum: 12 })])).toEqual({ reason: "ends-later", until: "2027-10-01" });
    expect(judged([member({ actions: ["undo-cancel"], endsAt: at("2027-03-01") })])).toEqual({ reason: "ends-later", until: "2027-03-01" });
    expect(judged([cancelled(), member({ id: "m2", actions: [], endsAt: at("2027-03-01") }), cancelled({ id: "m3" })], [plan({ minimum: 12 })])).toEqual({ reason: "ends-later", until: "2027-10-01" });
  });
  it("where its last charge can't be known, what is paid runs out first", () => {
    expect(judged([cancelled()], [])).toEqual({ reason: "ends-later", until: "2026-11-01" });
    const moved = plan({ minimum: 1, pause: { perYear: 2, min: 1, max: 2, noticeDays: 0, fee: null, movesTerm: true } });
    expect(judged([cancelled()], [moved])).toEqual({ reason: "ends-later", until: "2026-11-01" });
  });
  it("a payment left open may still go through", () => {
    expect(judged([member({ status: "pending", actions: [] })])).toEqual({ reason: "starting", until: null });
    expect(judged([cancelled(), member({ status: "pending", actions: [] }), member({ id: "m2" })])).toEqual({ reason: "running", until: null });
  });
  it("nobody else is kept: nothing held, only paid days left, a trial without a card, one ended, one somebody else pays for", () => {
    expect(judged([])).toBeNull();
    expect(judged([cancelled()])).toBeNull();
    expect(judged([cancelled()], [plan({ minimum: 1 })])).toBeNull();
    expect(judged([cancelled({ way: "link", service: null })], [plan({ minimum: 12 })])).toBeNull();
    expect(judged([member({ status: "trialing", way: "trial" }), member({ status: "ended", actions: [] }), member({ paidByOther: true, actions: [] })])).toBeNull();
    expect(judged([member({ status: "trialing", paidThrough: null, trialEndsAt: at("2026-10-20"), endsAt: at("2026-10-20"), actions: ["undo-cancel"] })])).toBeNull();
  });
});

describe("the delete", () => {
  /** A page on a server that holds `mine`, and answers the delete with `answer`; what it was asked is kept. */
  const page = (mine: PublicMembership[] | null, answer: { status: number; body: unknown } = { status: 200, body: { data: { keptBalances: 2, giftsNotLinked: false } } }) => {
    const asked: string[] = [];
    const fetch = async (url: unknown, init?: RequestInit) => {
      const path = new URL(String(url)).pathname, method = init?.method ?? "GET";
      asked.push(`${method} ${path}`);
      const { status, body } = method === "DELETE" ? answer : mine === null ? { status: 503, body: {} } : { status: 200, body: { data: { member: true, memberships: mine } } };
      return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    };
    const client = createPublicClient({ baseUrl: "https://studio.example", publishableKey: "pk_test", fetch: fetch as typeof globalThis.fetch } as never)!;
    const port = liveSource(client, {} as never, { zone: "Europe/Berlin", offsetMs: Date.parse(at(TODAY)) - Date.now(), currency: "EUR" });
    return { port, sent: () => asked.filter((a) => a.startsWith("DELETE")), asked };
  };
  const why = (work: Promise<unknown>) => work.then(() => "deleted", (error: unknown) => (error instanceof StillPaying ? error.paying : error instanceof PayingUnread ? "unread" : error));

  it("isn't sent while one of the three stands, for a child's too", async () => {
    for (const [held, paying] of [
      [member({}), { reason: "running", until: null }],
      [member({ for: "child-1" }), { reason: "running", until: null }],
      [member({ actions: ["undo-cancel"], endsAt: at("2027-03-01") }), { reason: "ends-later", until: "2027-03-01" }],
      [member({ status: "pending", actions: [] }), { reason: "starting", until: null }],
    ] as const) {
      const p = page([held]);
      expect(await why(p.port.erase())).toEqual(paying);
      expect(p.sent()).toEqual([]);
      expect(p.asked).toEqual(["GET /api/v1/public/memberships/mine"]);
    }
  });
  it("isn't sent where the memberships can't be read", async () => {
    const p = page(null);
    expect(await why(p.port.erase())).toBe("unread");
    expect(p.sent()).toEqual([]);
  });
  it("goes through with nothing running, and says what keeps their name", async () => {
    for (const held of [[], [member({ paidByOther: true, actions: [] })]]) {
      const p = page(held);
      expect(await p.port.erase()).toEqual({ kept: 2 });
      expect(p.sent()).toHaveLength(1);
    }
  });
  it("asks each time: one cancelled meanwhile isn't held against them", async () => {
    const held = [member({})];
    const p = page(held);
    expect(await why(p.port.erase())).toMatchObject({ reason: "running" });
    held.length = 0;
    expect(await p.port.erase()).toEqual({ kept: 2 });
  });
  it("Adminium's own no is said the same way, though this client doesn't know its code", async () => {
    const no = (params: object) => ({ status: 409, body: { error: { code: "PUBLIC_MEMBERSHIP_RUNNING", message: "no", params } } });
    expect(await why(page([], no({ reason: "running" })).port.erase())).toEqual({ reason: "running", until: null });
    expect(await why(page([], no({ reason: "ends-later", until: "2027-03-01T22:59:00.000Z" })).port.erase())).toEqual({ reason: "ends-later", until: "2027-03-01" });
    expect(await why(page([], no({ reason: "starting", until: "2026-10-15T14:00:00.000Z" })).port.erase())).toEqual({ reason: "starting", until: "2026-10-15T14:00:00.000Z" });
    expect(await why(page([], { status: 409, body: { error: { code: "PUBLIC_OTHER", message: "no", params: { reason: "busy" } } } }).port.erase())).not.toHaveProperty("reason");
    // A client that knows the code hands it on as it is.
    expect(payingRefused({ code: "PUBLIC_MEMBERSHIP_RUNNING", status: 409, params: {} }, (m) => m)).toEqual({ reason: "running", until: null });
    expect(payingRefused(new TypeError("offline"), (m) => m)).toBeNull();
  });
});
