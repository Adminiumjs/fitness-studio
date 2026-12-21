/** The staff port on a live install: the person's own Adminium session, so every read and write is held to their rights. */
import { createSessionTransport, type StaffConfig } from "@adminiumjs/app-kit/staff";

import type { Row, RowsQuery, StaffMe, StaffPort, StaffRole, TableAction } from "./port.ts";
import { APP_KEY } from "../surface-nav.ts";

const PAGE = 200;
const ORDER: readonly StaffRole[] = ["manager", "desk", "instructor", "kiosk"];

/** The role of this app among the ones a person holds; whoever may change the settings and holds none is the owner. */
export function roleOf(slugs: readonly string[], ownsSettings: boolean): StaffRole | null {
  const held = new Set(slugs.filter((s) => s.startsWith(`${APP_KEY}-`)).map((s) => s.slice(APP_KEY.length + 1)));
  return ORDER.find((r) => held.has(r)) ?? (ownsSettings ? "owner" : null);
}

export function liveStaff(config: StaffConfig, refreshToken: () => Promise<string | null>, fetchImpl?: typeof fetch): StaffPort {
  const transport = createSessionTransport({
    tableOfRef: config.tables,
    connectionId: config.connectionId ?? undefined,
    installId: config.installId,
    staff: { csrfToken: config.csrfToken, timezone: config.timezone, timezoneSource: config.timezoneSource, serverTimezone: config.serverTimezone, currency: config.currency },
    refreshToken,
    ...(fetchImpl === undefined ? {} : { fetchImpl }),
  });
  const offset = config.now === null ? 0 : Date.parse(config.now) - Date.now();
  const path = async (table: string) => {
    const real = config.tables[table];
    if (real === undefined) throw new Error(`the app has no table "${table}" here`);
    // A write needs the session's token, which `config()` reads.
    await transport.port.config();
    return `/api/v1/data/${encodeURIComponent(await transport.connection())}/${encodeURIComponent(real)}`;
  };
  const allowed = config.access?.tables;
  const can = (table: string, action: TableAction) => (allowed === undefined ? true : (allowed[table] ?? []).includes(action));
  const me: StaffMe = {
    id: config.user?.id ?? null, name: config.user?.name ?? "", email: config.user?.email ?? "", secondFactorNeeded: config.secondFactorNeeded, can,
    role: roleOf((config.access?.roles ?? []).map((r) => r.slug), can("settings", "update")),
  };
  return {
    source: "live",
    me: () => me,
    now: () => Date.now() + offset,
    zone: () => config.timezone ?? config.serverTimezone ?? "UTC",
    currency: () => config.currency ?? "EUR",
    rows: async (table, query: RowsQuery = {}) => {
      const out: Row[] = [];
      for (;;) {
        const { data } = await transport.port.list<Row>(table, { limit: PAGE, offset: out.length, order: "id.asc", ...(query.where === undefined || query.where.length === 0 ? {} : { where: { and: query.where } }) });
        out.push(...data);
        if (data.length < PAGE) return out;
      }
    },
    create: async (table, values) => (await transport.mutate<{ data: Row }>(await path(table), "POST", { values })).data,
    update: async (table, id, patch) => (await transport.mutate<{ data: Row }>(`${await path(table)}/${encodeURIComponent(id)}`, "PATCH", { values: patch })).data,
    remove: async (table, id) => {
      await transport.mutate(`${await path(table)}/${encodeURIComponent(id)}`, "DELETE");
    },
  };
}
