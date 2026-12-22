/** The staff port on a live install: the person's own Adminium session, so every read and write is held to their rights. */
import { createSessionTransport, type StaffConfig } from "@adminiumjs/app-kit/staff";

import { createPublicClient, type PublicClient } from "@adminiumjs/public-client";

import { linesOf, questionsOf } from "../data/health.ts";
import { refOf } from "../data/live.ts";
import { num, PACK_SALE, str, yes } from "../data/rows.ts";
import type { Sheet } from "../data/answers.ts";
import { DeskRefused, DoorWaits, isOpen, type DeskDoors, type DeskSheet, type Entry, type Kiosk, type Preview, type Verdict, type Who, type HeldPack, type MemberPanel, type PriceAnswers, type SeriousRequest, type SignIn, type StaffDoorId } from "./desk.ts";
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

  // A key is text everywhere in this app, as it stands in an address and in a list to pick from; Adminium hands it out as a number.
  const keyed = (row: Row): Row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === "number" && (k === "id" || k.endsWith("_id")) ? String(v) : v]));
  const page = async (table: string, query: RowsQuery): Promise<Row[]> => {
    const out: Row[] = [];
    for (;;) {
      const { data } = await transport.port.list<Row>(table, { limit: PAGE, offset: out.length, order: "id.asc", ...(query.where === undefined || query.where.length === 0 ? {} : { where: { and: query.where } }) });
      out.push(...data.map(keyed));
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
  /** A door written against the Adminium that has it, and shut until this build says it is there (`STAFF_DOORS`). */
  const gate = <A extends unknown[], R>(door: StaffDoorId, run: (...args: A) => Promise<R>) => (...args: A): Promise<R> => (isOpen(door) ? run(...args) : waits(door)());

  // ── the desk's booking door ──
  const refused = (error: unknown): never => {
    const e = error as { code?: string; details?: { reason?: string } & Record<string, unknown> };
    if (e.code === "BOOK_REFUSED" && typeof e.details?.reason === "string") throw new DeskRefused(e.details.reason, e.details);
    throw error;
  };
  const named = (who: Who): Record<string, string> => ("person" in who ? { person: who.person } : { email: who.exact.trim() });
  /** Somebody named by their exact address is booked by it too: the key of a person kept at another location is refused. */
  const byAddress = new Map<string, string>();
  const readSheet = async (session: string, who: Who, payer?: string): Promise<DeskSheet> => {
    const ask = new URLSearchParams({ session, ...named(who), ...(payer === undefined ? {} : { payer }) });
    type Reply = Sheet & { person: string; payers: { id: string; name: string | null }[] };
    let sheet: Reply;
    try {
      sheet = (await transport.get<{ data: Reply }>(`${await path("bookings")}/book?${ask.toString()}`)).data;
    } catch (error) {
      if ((error as { status?: number }).status === 404 && "exact" in who) throw new DeskRefused("nobody");
      return refused(error);
    }
    const [[person], [klass], spots] = await Promise.all([rows("people", { where: [{ column: "id", op: "eq", value: sheet.person }] }), rows("sessions", { where: [{ column: "id", op: "eq", value: session }] }), sheet.spots === null ? [] : rows("spots")]);
    if ("exact" in who) byAddress.set(sheet.person, who.exact.trim());
    const gone = new Set([...(sheet.spots?.taken ?? []), ...(sheet.spots?.out ?? []).map((o) => o.id)]);
    return {
      person: { id: sheet.person, name: str(person?.["name"]) ?? sheet.payers.find((p) => p.id === sheet.person)?.name ?? "", home: str(person?.["home_location_id"]) },
      payers: sheet.payers.map((p) => ({ id: p.id, name: p.name ?? "" })), refusal: sheet.refusal?.reason === "rules" ? null : sheet.refusal, booking: sheet.booking, ways: sheet.ways, signed: sheet.rules.signed,
      spots: sheet.spots === null ? null : spots.filter((s) => String(s["room_id"]) === String(klass?.["room_id"]) && !gone.has(String(s["id"]))).map((s) => ({ id: String(s["id"]), name: str(s["name"]) ?? "" })),
      prepared: null,
    };
  };

  // ── the timetable's preview: a save tried and not made ──
  const HANDS: Record<string, string> = { time_by_hand: "time", room_by_hand: "room", places_by_hand: "places", kind_by_hand: "kind" };
  const tried = async (table: string, values: Row, id: string | null): Promise<Preview> => {
    interface Reply { timetable?: { rows: { id: string | number | null; what: Preview["rows"][number]["what"]; day: string | null; start: string | null; from?: { start: string | null }; because?: string; resource?: string; byHand?: string[]; held: number }[]; counts: Preview["counts"]; elsewhere: number } }
    const { timetable } = await send<Reply>(`${await path(table)}${id === null ? "" : `/${encodeURIComponent(id)}`}/dry-run`, "POST", { values });
    if (timetable === undefined) throw new DoorWaits("preview");
    const titles = new Map((await rows("sessions", { where: [{ column: "id", op: "in", value: timetable.rows.map((r) => r.id).filter((x) => x !== null) }] })).map((s) => [String(s["id"]), str(s["title"])]));
    return {
      counts: timetable.counts, elsewhere: timetable.elsewhere,
      rows: timetable.rows.map((r) => ({ id: r.id === null ? null : String(r.id), what: r.what, startsAt: r.start, from: r.from?.start ?? null, because: r.because ?? (r.resource === undefined ? null : r.resource === "room_id" ? "room" : "instructor"), byHand: (r.byHand ?? []).map((h) => HANDS[h] ?? h), held: r.held, title: r.id === null ? null : (titles.get(String(r.id)) ?? null) })),
    };
  };

  const panelOf = async (membership: string): Promise<MemberPanel | null> => {
    const ask = `connectionId=${encodeURIComponent(await transport.connection())}&table=${encodeURIComponent(await transport.tableId(tables["memberships"] ?? "memberships"))}&memberKey=${encodeURIComponent(membership)}`;
    interface Reply {
      membership: { id: string; status: string; cancelAtPeriodEnd: boolean; paidThrough: string | null; endedAt: string | null; cancelledBy: string | null; cancelReceivedAt: string | null; pauseFrom: string | null; provider: string | null };
      actions: MemberPanel["actions"];
      plans: { key: string; name: string; amount: string }[];
      priceOffer: { amount: string; previous: string; movesFrom: string; offeredAt: string; acceptedAt: string | null } | null;
      requests: { state: string }[];
      unused: { amount: string } | null;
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
      waiting: reply.requests.some((r) => r.state === "open"), unused: reply.unused === null ? null : Number(reply.unused.amount),
    };
  };
  // ── the door ──
  interface Read { ok: boolean; why?: Extract<Entry, { ok: false }>["why"]; at?: string | null; place?: string | null; row?: About | null }
  interface About { key: string; person: { key: string; name: string | null } | null; startsAt: string | null; place: string | null; record: Row; signed: boolean | null }
  const lookAt = async (text: string): Promise<Entry> => {
    const { data } = await send<{ data: Read & Partial<About> }>(`/api/v1/apps/${APP_KEY}/look-up`, "POST", { value: text.trim() });
    const about = data.ok ? (data as unknown as About) : (data.row ?? null);
    const person = about?.person == null ? null : { id: about.person.key, name: about.person.name ?? "" };
    const [klass] = about === null || about.record["session_id"] == null ? [] : await rows("sessions", { where: [{ column: "id", op: "eq", value: about.record["session_id"] }] });
    const [[room], [teacher]] = klass === undefined ? [[], []] : await Promise.all([rows("rooms", { where: [{ column: "id", op: "eq", value: klass["room_id"] }] }), klass["instructor_id"] == null ? [] : rows("instructors", { where: [{ column: "id", op: "eq", value: klass["instructor_id"] }] })]);
    const facts = about === null ? {} : { booking: about.key, title: str(about.record["title"]) ?? "", startsAt: about.startsAt ?? "", spot: str(about.record["spot_name"]), room: str(room?.["name"]) ?? "" };
    if (!data.ok) return { ok: false, why: data.why!, person, ...facts, ...(data.at == null ? {} : { at: data.at }), ...(data.place == null ? {} : { place: data.place }), sign: data.why === "rules" };
    return { ok: true, person, first: person?.name.split(" ")[0] ?? "", instructor: str(teacher?.["name"]), promoted: yes(about!.record["promoted"]), used: null, signed: about!.signed !== false, booking: "", title: "", startsAt: "", spot: null, room: "", ...facts };
  };
  /** The tablet's own key, beside its sign-in: absent while tablets are switched off. It reads a pass and lets in at once. */
  let tablet: PublicClient | null = null;
  const asTablet = (): PublicClient | null => {
    const key = config.publicKeys?.["kiosk"];
    if (key === undefined) return null;
    return (tablet ??= createPublicClient({ baseUrl: typeof location === "undefined" ? "http://tablet.invalid" : location.origin, publishableKey: key, csrfToken: () => config.csrfToken, ...(fetchImpl === undefined ? {} : { fetch: ((url: string, init?: RequestInit) => fetchImpl(url.replace("http://tablet.invalid", ""), init)) as typeof fetch }) }));
  };
  /** What was read last, and the words shown under it: signed, the same is read again. */
  let shown: { value: string; text: string | null } | null = null;
  const enter = async (value: string, sign?: { name: string; text: string }): Promise<Entry> => {
    const door = asTablet();
    if (door === null) return { ok: false, why: "none", person: null };
    const e = await door.passes.enter(value, sign);
    if (e.ok) return { ok: true, booking: "", person: null, first: e.first, title: str(e.record["title"]) ?? "", startsAt: e.startsAt ?? "", spot: str(e.record["spot_name"]), room: "", instructor: null, promoted: false, used: null, signed: true };
    shown = { value, text: e.sign?.text ?? null };
    return { ok: false, why: e.why, person: null, ...(e.at === null ? {} : { at: e.at }), ...(e.place === null ? {} : { place: e.place }), sign: e.sign !== null };
  };
  const tabletOf = async (): Promise<Kiosk> => {
    const door = asTablet();
    const off: Kiosk = { studio: "", place: "", on: false, rules: null };
    if (door === null) return off;
    try {
      const { refs } = await door.config();
      const first = async (table: string) => (await door.list<Row>(refOf(refs, table, "read"), { limit: 1 })).data[0];
      const [studio, place, rules] = await Promise.all([first("settings"), first("locations"), first("house_rules")]);
      return { studio: str(studio?.["studio_name"]) ?? "", place: str(place?.["name"]) ?? "", on: place !== undefined, rules: rules === undefined ? null : { version: num(rules["version"]) ?? 1, body: str(rules["body"]) ?? "", from: str(rules["published_at"]) } };
    } catch (error) {
      // Switched off in the settings, or this tablet's sign-in was taken back.
      const status = (error as { status?: number }).status ?? 0;
      if (status === 401 || status === 403 || status === 404 || (error as { code?: string }).code === "PUBLIC_KEY_OFF") return off;
      throw error;
    }
  };

  const settingsIds = async (): Promise<string[]> => (await transport.get<{ data: { tables: { settings: { id: string; appKey: string } }[] } }>("/api/v1/payments/memberships")).data.tables.filter((t) => t.settings.appKey === APP_KEY).map((t) => t.settings.id);

  const desk: DeskDoors = {
    open: isOpen,
    sheet: gate("book", readSheet),
    book: gate("book", async (ask) => {
      const outside = ask.pays !== undefined && ask.pays.by !== "link" ? ask.pays : null;
      interface Reply { data: { booking: Row; used: { name: string | null }; warnings: string[] } }
      const { data } = await send<Reply>(`${await path("bookings")}/book`, "POST", {
        session: ask.session, ...(byAddress.has(ask.person) ? { email: byAddress.get(ask.person) } : { person: ask.person }), key: crypto.randomUUID(), ...(ask.payer === undefined ? {} : { payer: ask.payer }), ...(ask.way === undefined ? {} : { way: ask.way }), ...(ask.id == null ? {} : { id: ask.id }), ...(ask.spot == null ? {} : { spot: ask.spot }), ...(ask.pays?.by === "link" ? { payByLink: true } : {}),
      }).catch(refused);
      if (outside !== null) await send(await path("payments"), "POST", { values: { booking_id: data.booking["id"], amount: num(data.booking["total"]), method: outside.by === "terminal" ? "card" : outside.by, till_receipt: outside.by === "till" ? outside.receipt : null, paid_at: new Date(now()).toISOString() } });
      return { booking: String(data.booking["id"]), used: data.used.name, held: data.booking["state"] === "held", signed: !data.warnings.includes("rules") };
    }),
    giveUp: gate("book", async ({ session, person, excused }) => {
      const { data } = await send<{ data: { late: boolean; gaveBack: unknown } }>(`${await path("bookings")}/book/cancel`, "POST", { session, person, ...(excused === true ? { excused: true } : {}) }).catch(refused);
      return { late: data.late, gaveBack: data.gaveBack !== null };
    }),
    moveSpot: gate("book", async (ask) => {
      await send(`${await path("bookings")}/book/spot`, "POST", ask).catch(refused);
    }),
    verdicts: gate("list", async (session) => {
      interface Line { id: string; person: { id: string }; books: boolean; reason: string | null; holding: string | null }
      const { data } = await transport.get<{ data: Line[] }>(`${await path("bookings")}/book/list?session=${encodeURIComponent(session)}`);
      // Without anything that pays they get the place to buy; anything else in the way, and they are passed over once.
      const NOTHING = ["nothing", "no-membership", "no-pack", "cover", "pack-cover"];
      return new Map(data.map((l): [string, Verdict] => [l.id, { person: l.person.id, then: l.books ? "booked" : NOTHING.includes(l.reason ?? "") ? "offered" : "passed", holds: l.holding === null ? null : { name: l.holding, left: null } }]));
    }),
    look: gate("pass", (text) => (me.role === "kiosk" ? enter(text) : lookAt(text))),
    kiosk: gate("pass", tabletOf),
    signRules: gate("sign", async (booking, name) => {
      if (me.role === "kiosk") {
        if (shown?.text == null) throw new Error("no text was shown");
        const done = await enter(shown.value, { name, text: shown.text });
        if (!done.ok) throw new DeskRefused(done.why);
        return;
      }
      const [[seat], [rules]] = await Promise.all([rows("bookings", { where: [{ column: "id", op: "eq", value: booking }] }), rows("house_rules", { where: [{ column: "state", op: "eq", value: "current" }] })]);
      await send(await path("rule_signatures"), "POST", { values: { person_id: seat!["person_id"], rules_id: rules!["id"], typed_name: name, where: "desk" } });
    }),
    previewSlot: gate("preview", (values, id) => tried("timetable_slots", values, id)),
    previewClosure: gate("preview", (values, id) => tried("closures", values, id)),
    holidays: gate("holidays", async () => {
      const [settings] = await rows("settings");
      const country = str(settings?.["country"]) ?? "";
      const days = tables["holiday-calendars/holidays"] === undefined ? [] : await rows("holiday-calendars/holidays", { where: [{ column: "country", op: "eq", value: country }] });
      return { calendar: country, days: days.map((d) => ({ id: String(d["id"]), day: String(d["day"]).slice(0, 10), name: str(d["name"]) ?? "" })).sort((a, b) => a.day.localeCompare(b.day)) };
    }),
    prepare: gate("sell", async ({ person, pack, place, why }) => {
      const [who] = await rows("people", { where: [{ column: "id", op: "eq", value: person }] });
      const email = str(who?.["email"]);
      if (email === null) throw new DeskRefused("nobody");
      // It waits a week for its buyer, who sees every fact and makes every tick themself.
      await send(await path("orders"), "POST", { values: { person_id: person, ...(place == null ? {} : { location_id: place }), channel: "link", proved: true, pay_until: new Date(now() + 7 * 86_400_000).toISOString() }, children: { order_lines: [{ values: { kind: "pack", pack_product_id: pack, ...(why === undefined ? {} : { intro_reason: why }) } }] } }).catch((error: unknown) => {
        if (JSON.stringify((error as { details?: unknown }).details ?? {}).includes("newcomers-only")) throw new DeskRefused("newcomers-only");
        throw error;
      });
      return { sentTo: email };
    }),
    // Reached by whoever teaches the person's next class alone, from the day before; each opening is written down by Adminium.
    health: gate("health", async (person) => {
      const [consent] = await rows("health_consents", { where: [{ column: "person_id", op: "eq", value: person }] });
      const answers = consent === undefined ? null : str(consent["answer_id"]);
      if (consent === undefined || answers === null) throw new DeskRefused("nobody");
      const { data } = await transport.get<{ data: Row }>(`${await path("forms/health_answers")}/${encodeURIComponent(answers)}`);
      const read = (v: unknown) => (typeof v === "string" ? (JSON.parse(v) as unknown) : v);
      const values = read(data["values"]) as Record<string, unknown>;
      const guardian = consent["given_by_id"] == null ? [] : await rows("guardian_links", { where: [{ column: "guardian_id", op: "eq", value: consent["given_by_id"] }] }).catch(() => []);
      return { lines: linesOf(questionsOf(read(data["asked"]) as unknown[], str(data["language"]) ?? ""), values), confirmedOn: String(consent["confirmed_at"]), givenBy: str(guardian[0]?.["guardian_name"]) };
    }),
    signIns: async () => {
      if (me.role !== "owner") return null;
      interface User { id: string; name: string; email: string; status: string; totpEnabled: boolean; roles: { slug: string }[] }
      const out: SignIn[] = [];
      for (let after: string | null = null; ; ) {
        const page: { users: User[]; nextCursor: string | null } | null = await transport.get<{ users: User[]; nextCursor: string | null }>(`/api/v1/users?limit=${String(PAGE)}${after === null ? "" : `&cursor=${encodeURIComponent(after)}`}`).catch((error: unknown) => {
          if ((error as { status?: number }).status === 403) return null;
          throw error;
        });
        if (page === null) return null;
        for (const u of page.users) {
          const slugs = u.roles.map((r) => r.slug);
          const roles: StaffRole[] = [...ORDER.filter((r) => slugs.includes(`${APP_KEY}-${r}`)), ...(u.id === me.id ? (["owner"] as const) : [])];
          if (roles.length > 0) out.push({ id: u.id, name: u.name, email: u.email.endsWith(".invalid") ? "" : u.email, roles, ready: u.status === "active" && (u.totpEnabled || roles.every((r) => r === "kiosk" || r === "owner")), sample: u.status === "sample" });
        }
        after = page.nextCursor;
        if (after === null) return out.sort((a, b) => a.name.localeCompare(b.name));
      }
    },
    shares: async () => (can("health_consents", "read") ? (await rows("health_consents")).map((c) => String(c["person_id"])) : []),
    // The owner's alone. The request has no name of its own here, and the file none it ever had.
    proof: gate("proof", async (request) => {
      const [asked] = await rows("serious_requests", { where: [{ column: "ref", op: "eq", value: request }] });
      if (asked === undefined) return null;
      const files = await rows("serious_reason_files", { where: [{ column: "person_id", op: "in", value: [asked["person_id"], asked["payer_id"]].filter((x) => x != null) }] });
      const mine = files.find((x) => String(x["request_id"]) === String(asked["id"]));
      const file = str(mine?.["file"]);
      if (file === null) return null;
      return {
        name: null, at: null, closesAt: new Date(Date.parse(String(asked["created_at"])) + 30 * 86_400_000).toISOString(),
        open: async () => {
          const res = await (fetchImpl ?? fetch)(`/api/v1/files/${encodeURIComponent(file)}/content`);
          if (!res.ok) throw Object.assign(new Error("the proof can't be opened"), { status: res.status });
          return res.blob();
        },
      };
    }),
    find: async (exact) => {
      const [row] = await rows("people", { where: [{ column: "email", op: "eq", value: exact.trim().toLowerCase() }] });
      if (row === undefined && me.role !== "owner") {
        // Somebody kept at another location is not "nobody", and only the booking door names them: asked beside any class to come.
        const [klass] = (await rows("sessions", { where: [{ column: "state", op: "eq", value: "planned" }, { column: "starts_at", op: "gte", value: new Date(now()).toISOString() }] })).slice(0, 1);
        if (klass === undefined) throw new DoorWaits("book");
        return readSheet(String(klass["id"]), { exact }).then((s) => s.person, (error: unknown) => { if (error instanceof DeskRefused && error.refusal.reason === "nobody") return null; throw error; });
      }
      return row === undefined ? null : { id: String(row["id"]), name: str(row["name"]) ?? "", home: str(row["home_location_id"]) };
    },
    letIn: async (booking) => {
      // Read on the tablet, a good pass has let them in already.
      if (me.role === "kiosk") return;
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
        const pack = seen.find((v) => PACK_SALE.test(String(v["sale_table"])) && String(v["sale_row"]) === String(l["id"]));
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
    // That one waits, and nothing of it: what somebody wrote, and who, is the owner's to read.
    waitingRequests: async () => {
      try {
        return (await transport.get<{ data: { waiting: number } }>(`/api/v1/payments/memberships/requests/count?app=${APP_KEY}`)).data.waiting;
      } catch (error) {
        if ([403, 404].includes((error as { status?: number }).status ?? 0)) return null;
        throw error;
      }
    },
    decide: async (id, decision) => {
      await send("/api/v1/payments/memberships/request", "POST", decision.accept ? { id, decision: "accept", end: decision.end, refund: null } : { id, decision: "refuse", note: decision.note });
    },
    // Adminium keeps each offer on its membership and answers one at a time: only whoever pays another price than their
    // plan's is asked about, which is nobody in a studio whose prices stand still.
    // Every price asked about that somebody pays or was offered: Adminium keeps the answers, a page of them at a time.
    priceChanges: async () => {
      interface Reply { data: { offers: { memberKey: string | null; planKey: string; amount: string; previous: string; movesFrom: string; offeredAt: string; acceptedAt: string | null }[]; next: string | null } }
      const members = new Map((await rows("memberships")).map((m) => [String(m["id"]), String(m["person_id"])]));
      const found = new Map<string, PriceAnswers>();
      for (const id of await settingsIds()) {
        for (let after: string | null = "", n = 0; after !== null && n < 50; n += 1) {
          const page: Reply = await transport.get<Reply>(`/api/v1/payments/memberships/price-offers?${new URLSearchParams({ settingsId: id, limit: "200", ...(after === "" ? {} : { after }) }).toString()}`);
          for (const o of page.data.offers) {
            if (o.memberKey === null) continue;
            const one = found.get(o.planKey) ?? { plan: o.planKey, from: Number(o.previous), to: Number(o.amount), on: o.movesFrom.slice(0, 10), askedAt: o.offeredAt, answers: [] };
            if (one.on !== o.movesFrom.slice(0, 10)) continue;
            one.answers.push({ member: o.memberKey, person: members.get(o.memberKey) ?? "", answer: o.acceptedAt !== null ? "accepted" : Date.parse(o.movesFrom) <= now() ? "kept" : "waiting", askedAt: o.offeredAt });
            found.set(o.planKey, one);
          }
          after = page.data.next;
        }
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
    create: async (table, values) => keyed((await send<{ data: Row }>(await path(table), "POST", { values })).data),
    update: async (table, id, patch) => keyed((await send<{ data: Row }>(`${await path(table)}/${encodeURIComponent(id)}`, "PATCH", { values: patch })).data),
    remove: async (table, id) => {
      await send(`${await path(table)}/${encodeURIComponent(id)}`, "DELETE");
    },
    desk,
  };
}
