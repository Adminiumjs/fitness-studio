/** The staff port on a live install: the person's own Adminium session, so every read and write is held to their rights. */
import { createSessionTransport, type StaffConfig } from "@adminiumjs/app-kit/staff";

import { num, str } from "../data/rows.ts";
import { DoorWaits, isOpen, type DeskDoors, type HeldPack, type MemberPanel, type PriceAnswers, type SeriousRequest, type StaffDoorId } from "./desk.ts";
import type { Row, RowsQuery, StaffMe, StaffPort, StaffRole, TableAction } from "./port.ts";
import { APP_KEY } from "../surface-nav.ts";

/** Adminium's data route answers at most this many rows at once. */
const PAGE = 200;
/** The longest list of keys asked about in one question. */
const ASK = 100;
const ORDER: readonly StaffRole[] = ["manager", "desk", "instructor", "kiosk"];

/** The role of this app among the ones a person holds; whoever may change the settings and holds none is the owner. */
export function roleOf(slugs: readonly string[], ownsSettings: boolean): StaffRole | null {
  const held = new Set(slugs.filter((s) => s.startsWith(`${APP_KEY}-`)).map((s) => s.slice(APP_KEY.length + 1)));
  return ORDER.find((r) => held.has(r)) ?? (ownsSettings ? "owner" : null);
}

export function liveStaff(config: StaffConfig, refreshToken: () => Promise<string | null>, fetchImpl?: typeof fetch): StaffPort {
  // An add-on's tables are read as the app's own, by `<key>/<table>`, under this person's rights.
  const addOnTables = Object.fromEntries(Object.entries(config.addOns ?? {}).flatMap(([key, addOn]) => Object.entries(addOn.tables).map(([short, real]) => [`${key}/${short}`, real] as const)));
  const tables: Record<string, string> = { ...config.tables, ...addOnTables };
  const transport = createSessionTransport({
    tableOfRef: tables,
    connectionId: config.connectionId ?? undefined,
    installId: config.installId,
    staff: { csrfToken: config.csrfToken, timezone: config.timezone, timezoneSource: config.timezoneSource, serverTimezone: config.serverTimezone, currency: config.currency },
    refreshToken,
    ...(fetchImpl === undefined ? {} : { fetchImpl }),
  });
  const offset = config.now === null ? 0 : Date.parse(config.now) - Date.now();
  const now = () => Date.now() + offset;
  // A write needs the session's token, which `config()` reads: asked once.
  let ready: Promise<unknown> | null = null;
  const send = async <T,>(path: string, method: "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown): Promise<T> => {
    await (ready ??= transport.port.config());
    return transport.mutate<T>(path, method, body);
  };
  const path = async (table: string) => {
    const real = tables[table];
    if (real === undefined) throw new Error(`the app has no table "${table}" here`);
    return `/api/v1/data/${encodeURIComponent(await transport.connection())}/${encodeURIComponent(real)}`;
  };
  const allowed = config.access?.tables;
  const can = (table: string, action: TableAction) => (allowed === undefined ? tables[table] !== undefined : (allowed[table] ?? allowed[tables[table] ?? ""] ?? []).includes(action));
  const me: StaffMe = {
    id: config.user?.id ?? null, name: config.user?.name ?? "", email: config.user?.email ?? "", secondFactorNeeded: config.secondFactorNeeded, can,
    role: roleOf((config.access?.roles ?? []).map((r) => r.slug), can("settings", "update")),
  };

  const page = async (table: string, query: RowsQuery): Promise<Row[]> => {
    const out: Row[] = [];
    for (;;) {
      const { data } = await transport.port.list<Row>(table, { limit: PAGE, offset: out.length, order: "id.asc", ...(query.where === undefined || query.where.length === 0 ? {} : { where: { and: query.where } }) });
      out.push(...data);
      if (data.length < PAGE) return out;
    }
  };
  const rows = async (table: string, query: RowsQuery = {}): Promise<Row[]> => {
    // A long list of keys is asked about in parts.
    const long = (query.where ?? []).find((w) => w.op === "in" && (w.value as unknown[]).length > ASK);
    if (long === undefined) return (query.where ?? []).some((w) => w.op === "in" && (w.value as unknown[]).length === 0) ? [] : page(table, query);
    const keys = long.value as unknown[];
    const parts: Row[][] = [];
    for (let i = 0; i < keys.length; i += ASK) parts.push(await page(table, { where: query.where!.map((w) => (w === long ? { ...w, value: keys.slice(i, i + ASK) } : w)) }));
    return parts.flat();
  };

  const waits = (door: StaffDoorId) => async (): Promise<never> => {
    throw new DoorWaits(door);
  };
  const panelOf = async (membership: string): Promise<MemberPanel | null> => {
    const ask = `connectionId=${encodeURIComponent(await transport.connection())}&table=${encodeURIComponent(await transport.tableId(tables["memberships"] ?? "memberships"))}&memberKey=${encodeURIComponent(membership)}`;
    interface Reply {
      membership: { id: string; status: string; cancelAtPeriodEnd: boolean; paidThrough: string | null; endedAt: string | null; cancelledBy: string | null; cancelReceivedAt: string | null; pauseFrom: string | null; provider: string | null };
      actions: MemberPanel["actions"];
      plans: { key: string; name: string; amount: string }[];
      priceOffer: { amount: string; previous: string; movesFrom: string; offeredAt: string; acceptedAt: string | null } | null;
      requests: { state: string }[];
    }
    let reply: Reply | null;
    try {
      reply = (await transport.get<{ data: Reply | null }>(`/api/v1/payments/memberships/member?${ask}`)).data;
    } catch (error) {
      if ((error as { status?: number }).status === 404) return null;
      throw error;
    }
    if (reply === null) return null;
    const m = reply.membership;
    return {
      id: m.id, status: m.status, endsAt: m.endedAt ?? (m.cancelAtPeriodEnd ? m.paidThrough : null), cancelledBy: m.cancelledBy, cancelReceivedAt: m.cancelReceivedAt, pauseFrom: m.pauseFrom, provider: m.provider,
      actions: reply.actions, plans: reply.plans.map((p) => ({ key: p.key, name: p.name, amount: Number(p.amount) })),
      offer: reply.priceOffer === null ? null : { amount: Number(reply.priceOffer.amount), previous: Number(reply.priceOffer.previous), from: reply.priceOffer.movesFrom, offeredAt: reply.priceOffer.offeredAt, acceptedAt: reply.priceOffer.acceptedAt },
      waiting: reply.requests.some((r) => r.state === "open"),
    };
  };
  const settingsIds = async (): Promise<string[]> => (await transport.get<{ data: { tables: { settings: { id: string; appKey: string } }[] } }>("/api/v1/payments/memberships")).data.tables.filter((t) => t.settings.appKey === APP_KEY).map((t) => t.settings.id);

  const desk: DeskDoors = {
    open: isOpen,
    sheet: waits("book"),
    book: waits("book"),
    giveUp: waits("book"),
    moveSpot: waits("book"),
    verdicts: waits("list"),
    look: waits("pass"),
    kiosk: waits("pass"),
    signRules: waits("sign"),
    previewSlot: waits("preview"),
    previewClosure: waits("preview"),
    holidays: waits("holidays"),
    prepare: waits("sell"),
    health: waits("health"),
    shares: async () => [],
    proof: waits("proof"),
    find: async (exact) => {
      const [row] = await rows("people", { where: [{ column: "email", op: "eq", value: exact.trim().toLowerCase() }] });
      return row === undefined ? null : { id: String(row["id"]), name: str(row["name"]) ?? "", home: str(row["home_location_id"]) };
    },
    letIn: async (booking) => {
      await send(`${await path("bookings")}/${encodeURIComponent(booking)}`, "PATCH", { values: { state: "attended", came_by: me.role === "instructor" ? "instructor" : "desk" } });
    },
    // Offers keeps the packs. Whoever may not read them sees what was bought, and nothing about what is left.
    packs: async (people) => {
      const orders = await rows("orders", { where: [{ column: "person_id", op: "in", value: [...people] }] });
      const lines = [
        ...(await rows("order_lines", { where: [{ column: "order_id", op: "in", value: orders.map((o) => o["id"]) }] })),
        ...(await rows("order_lines", { where: [{ column: "for_person_id", op: "in", value: [...people] }] })),
      ].filter((l, i, all) => l["kind"] === "pack" && all.findIndex((x) => x["id"] === l["id"]) === i);
      const paid = new Map(orders.filter((o) => o["state"] === "paid").map((o) => [String(o["id"]), o]));
      // An older Offers does not say which sale a pack came from: then what is left is not known here.
      const seen = can("offers/vouchers", "read") ? await rows("offers/vouchers", { where: [{ column: "sale_row", op: "in", value: lines.map((l) => String(l["id"])) }] }).catch(() => []) : [];
      return lines.flatMap((l): HeldPack[] => {
        const order = paid.get(String(l["order_id"]));
        if (order === undefined) return [];
        const pack = seen.find((v) => String(v["sale_row"]) === String(l["id"]));
        return [{ id: String(l["id"]), name: str(l["name"]) ?? "", left: pack === undefined ? null : num(pack["uses_left"]), of: num(l["classes"]) ?? 0, until: pack === undefined ? null : (str(pack["expires_on"])?.slice(0, 10) ?? null), holder: String(order["person_id"]), forPerson: str(l["for_person_id"]) }];
      });
    },
    lastVisits: async () => {
      const since = new Date(now() - 180 * 86_400_000).toISOString();
      const out = new Map<string, string>();
      for (const b of await rows("bookings", { where: [{ column: "state", op: "eq", value: "attended" }, { column: "starts_at", op: "gte", value: since }] })) {
        const [who, at] = [String(b["person_id"]), String(b["starts_at"])];
        if ((out.get(who) ?? "") < at) out.set(who, at);
      }
      return out;
    },
    panel: panelOf,
    act: async (id, input) => {
      await send("/api/v1/payments/memberships/action", "POST", { id, ...input, ...(input.action === "record-cancel" ? { kind: input.kind === "serious" ? "extraordinary" : "ordinary" } : {}) });
    },
    requests: async () => {
      interface Reply { data: { requests: { id: string; memberKey: string | null; receivedAt: string; wishedOn: string | null; fallbackAt: string | null; reason: string | null; source: string; state: SeriousRequest["state"]; currency: string | null }[] } }
      const out: SeriousRequest[] = [];
      for (const id of await settingsIds()) {
        const { data } = await transport.get<Reply>(`/api/v1/payments/memberships/requests?settingsId=${encodeURIComponent(id)}`);
        out.push(...data.requests.map((r) => ({ id: r.id, member: r.memberKey ?? "", receivedAt: r.receivedAt, wishedOn: r.wishedOn, fallbackAt: r.fallbackAt, reason: r.reason, viaPage: r.source !== "letter", state: r.state, currency: r.currency })));
      }
      return out;
    },
    waitingRequests: async () => {
      try {
        const { data } = await transport.get<{ data: { tables: { settings: { appKey: string }; counts: { requests?: number } }[] } }>("/api/v1/payments/memberships");
        return data.tables.filter((t) => t.settings.appKey === APP_KEY).reduce((n, t) => n + (t.counts.requests ?? 0), 0);
      } catch (error) {
        if ((error as { status?: number }).status === 403) return null;
        throw error;
      }
    },
    decide: async (id, decision) => {
      await send("/api/v1/payments/memberships/request", "POST", decision.accept ? { id, decision: "accept", end: decision.end, refund: null } : { id, decision: "refuse", note: decision.note });
    },
    // Adminium keeps each offer on its membership: asked one by one, for the plans whose price moved.
    priceChanges: async () => {
      const running = (await rows("memberships", { where: [{ column: "status", op: "in", value: ["active", "ending", "past_due", "paused"] }] })).slice(0, 400);
      const found = new Map<string, PriceAnswers>();
      for (let i = 0; i < running.length; i += 6) {
        const part = running.slice(i, i + 6);
        const panels = await Promise.all(part.map((m) => panelOf(String(m["id"]))));
        panels.forEach((p, n) => {
          if (p?.offer == null) return;
          const plan = String(part[n]!["plan_id"]);
          const one = found.get(plan) ?? { plan, from: p.offer.previous, to: p.offer.amount, on: p.offer.from.slice(0, 10), askedAt: p.offer.offeredAt, answers: [] };
          one.answers.push({ member: String(part[n]!["id"]), person: String(part[n]!["person_id"]), answer: p.offer.acceptedAt !== null ? "accepted" : Date.parse(p.offer.from) <= now() ? "kept" : "waiting", askedAt: p.offer.offeredAt });
          found.set(plan, one);
        });
      }
      return [...found.values()];
    },
    payments: async () => ({ on: config.payments?.on ?? false, online: config.payments?.online ?? false, services: Object.keys(config.addOns ?? {}).filter((k) => k.startsWith("payments-")).map((k) => k.slice("payments-".length)) }),
    sample: async () => ({ loaded: (await transport.get<{ loaded?: boolean }>(`/api/v1/apps/${APP_KEY}/sample-data`)).loaded === true }),
    setSample: async (on) => {
      const at = `/api/v1/apps/${APP_KEY}/sample-data`;
      if (!on) {
        await send(`${at}/remove`, "POST", { keepChanged: true });
        return;
      }
      await send(at, "POST", {});
      for (let i = 0; i < 150; i += 1) {
        if ((await transport.get<{ loaded?: boolean }>(at)).loaded === true) return;
        await new Promise((r) => setTimeout(r, 2000));
      }
      throw new Error("the sample is still being added");
    },
    signOut: async () => {
      await send("/api/v1/auth/logout", "POST").catch(() => undefined);
      // The whole window, when Adminium frames the page: signing out ends that page's sign-in too.
      (window.top ?? window).location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
    },
  };

  return {
    source: "live",
    me: () => me,
    now,
    zone: () => config.timezone ?? config.serverTimezone ?? "UTC",
    currency: () => config.currency ?? "EUR",
    addOns: () => Object.keys(config.addOns ?? {}),
    rows,
    create: async (table, values) => (await send<{ data: Row }>(await path(table), "POST", { values })).data,
    update: async (table, id, patch) => (await send<{ data: Row }>(`${await path(table)}/${encodeURIComponent(id)}`, "PATCH", { values: patch })).data,
    remove: async (table, id) => {
      await send(`${await path(table)}/${encodeURIComponent(id)}`, "DELETE");
    },
    desk,
  };
}
