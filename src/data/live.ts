/**
 * The member side on a live install: Adminium's public client on the studio's browser key, as the signed-in member.
 *
 * Reads go through the entries of `src/manifest/public.ts`. A door that waits (`doors.ts`) throws `WaitingDoor` and its
 * part is not drawn; the calls behind it are written to the door's published shape, so opening it is one line there.
 */
import { cancelFieldProblem } from "@adminiumjs/legal-kit";
import { PublicApiError, type PublicClient, type PublicMembership, type PublicMembershipPlan, type PublicRefConfig } from "@adminiumjs/public-client";

import { addDays, dayIn } from "../i18n/format.ts";
import { answerOf, cancelOf, refusalOf, refusedWith, type Around, type PausePreview, type Sheet, type SheetBooking, type SheetRefusal } from "./answers.ts";
import { isLive, type DoorId } from "./doors.ts";
import {
  firstOf, Late, Refused, SignInError, TooMany, WaitingDoor,
  type BookAnswer, type Booking, type Child, type FeeView, type House, type LegalKind, type LegalShelf, type Me, type MemberPort, type MembershipState, type MembershipView, type OwedView, type PackView, type Plan, type PriceList, type Receipt,
  type Service, type Session, type SignInProblem, type Studio, type Waiting, type Wallet, type Withdrawable, type Withdrawn,
} from "./port.ts";
import { dropInsOf, houseOf, idOf, num, packsOf, plansOf, sessionOf, spotKindOf, str, studioOf, yes, type Row } from "./rows.ts";
import { DoorError, type Raw } from "./raw.ts";

/** At most this many pages of one list: a studio's classes for a few weeks, never a city's. */
const MOST_PAGES = 20;
/** Adminium names a table's entry for the key `<app>_<table>`, with what tells two entries of one table apart after it. */
export function refOf(refs: Readonly<Record<string, PublicRefConfig>>, table: string, action: "read" | "create" | "update"): string {
  if (refs[table] !== undefined) return table;
  const pattern = new RegExp(`(?:^|_)${table}(?:_(?:claimed|verified|unlocked))?(?:_\\d+)?$`);
  const fits = Object.entries(refs).filter(([ref, r]) => pattern.test(ref) && r.actions.includes(action));
  // `pack_products` ends as `products` would: the shortest name is the table's own.
  return fits.sort((a, b) => a[0].length - b[0].length)[0]?.[0] ?? table;
}

const PROBLEMS: Record<string, SignInProblem> = {
  PUBLIC_CODE_TOO_SOON: "too-soon", PUBLIC_CODE_UNAVAILABLE: "no-mail", PUBLIC_CODE_LOCKED: "locked", PUBLIC_CLAIM_LOCKED: "locked", PUBLIC_CODE_LIMIT: "locked", PUBLIC_RATE_LIMITED: "locked", PUBLIC_CODE_EXPIRED: "expired", PUBLIC_NETWORK_UNAVAILABLE: "offline",
};
const signInError = (error: unknown): never => {
  if (error instanceof SignInError) throw error;
  if (!(error instanceof PublicApiError)) throw new SignInError("other");
  if (error.elsewhere !== null) throw new SignInError("elsewhere", error.elsewhere.home);
  throw new SignInError(PROBLEMS[error.code] ?? "other");
};

export const serviceOf = (key: string | null | undefined): Service | null => (key == null ? null : key.includes("paypal") ? "paypal" : key.includes("gocardless") ? "gocardless" : key.includes("stripe") ? "stripe" : null);
const STATES: Record<string, MembershipState> = { pending: "pending", scheduled: "scheduled", trialing: "active", active: "active", past_due: "past_due", lapsed: "past_due", paused: "paused", cancelling: "ending", ended: "ended" };
const LEGAL: Record<LegalKind, string> = { notice: "legal_notice", privacy: "privacy", terms: "terms", withdrawal: "withdrawal_info", accessibility: "accessibility" };
const WITHDRAW_DAYS = 14;

/** A guardian link as Adminium answers it. */
interface LinkWire { id: string; state: string; person: { key: string; name: string | null }; reaches: boolean; guardianProved: boolean; officeConfirmed: boolean; ended: boolean; invitationEndsAt?: string | null; invitationEnded?: boolean }

export function liveSource(client: PublicClient, raw: Raw, clock: { zone: string; offsetMs: number; currency: string | null; plans?: PublicMembershipPlan[] }): MemberPort {
  let refs: Promise<Readonly<Record<string, PublicRefConfig>>> | null = null;
  const ref = async (table: string, action: "read" | "create" | "update" = "read") => refOf(await (refs ??= client.config().then((c) => c.refs)), table, action);
  const all = async (table: string, where?: Parameters<PublicClient["list"]>[1]): Promise<Row[]> => {
    const name = await ref(table);
    const out: Row[] = [];
    let cursor: string | undefined;
    for (let n = 0; n < MOST_PAGES; n += 1) {
      const page = await client.list<Row>(name, { ...where, ...(cursor === undefined ? { offset: out.length } : { cursor }) });
      out.push(...page.data);
      if (typeof page.cursor?.next === "string") {
        cursor = page.cursor.next;
        continue;
      }
      const p = page.page;
      if (p === undefined || page.data.length === 0 || (p.total !== null ? out.length >= p.total : page.data.length < p.limit)) break;
    }
    return out;
  };
  /** The same rows, a child's, read as their guardian. */
  const ofChild = async (table: string, forId: string): Promise<Row[]> => (await raw.send<{ data: Row[] }>("GET", `/public/records/${await ref(table)}?limit=200`, { forId })).data;
  const now = () => Date.now() + clock.offsetMs;
  const today = () => dayIn(new Date(now()).toISOString(), clock.zone);
  const wait = (door: DoorId): never => {
    throw new WaitingDoor(door);
  };
  const need = (door: DoorId): void => {
    if (!isLive(door)) wait(door);
  };
  const signedIn = async () => (await client.signedInAs()) !== null;

  let houseRead: Promise<{ house: House; spots: Around["spots"] & { roomId?: string }[]; spotRows: Row[] }> | null = null;
  const facts = () =>
    (houseRead ??= (async () => {
      const [locations, rooms, spots, class_types, drop_ins, instructors, closures] = (await Promise.all(["locations", "rooms", "spots", "class_types", "drop_ins", "instructors", "closures"].map((t) => all(t)))) as [Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
      return { house: houseOf({ locations, rooms, spots, class_types, drop_ins, instructors, closures }), spots: [], spotRows: spots };
    })().catch((error: unknown) => {
      houseRead = null;
      throw error;
    }));
  const seen = new Map<string, Session>();
  const classes = async (ids: readonly string[]): Promise<void> => {
    const missing = [...new Set(ids)].filter((id) => !seen.has(id));
    if (missing.length === 0) return;
    for (const r of await all("sessions", { where: { column: "id", op: "in", value: missing } }).catch(() => [] as Row[])) {
      const s = sessionOf(r);
      seen.set(s.id, s);
    }
  };
  const links = async (): Promise<LinkWire[]> => {
    if (!(await signedIn())) return [];
    return (await raw.send<{ data: { following: LinkWire[] } }>("GET", "/public/guardians").catch(() => ({ data: { following: [] as LinkWire[] } }))).data.following;
  };
  const spotName = async (id: string | null) => (id === null ? null : str((await facts()).spotRows.find((s) => String(s["id"]) === id)?.["name"]));
  const me = async (): Promise<Me | null> => {
    const who = await client.signedInAs();
    if (who === null) return null;
    const [row] = (await client.list<Row>(await ref("people"), { limit: 1 })).data;
    if (row === undefined) return null;
    const [following, held] = await Promise.all([links(), client.memberships.mine().catch(() => ({ memberships: [] as PublicMembership[] }))]);
    const children: Child[] = following.filter((l) => l.reaches).map((l) => ({ id: l.person.key, name: l.person.name ?? "", born: null, age: null, login: { state: "none" }, rulesSignedAt: null }));
    const until = str(row["blocked_until"]);
    return {
      id: String(row["id"]), name: str(row["name"]) ?? "", email: who.email, phone: str(row["phone"]), language: str(row["language"]), homeLocationId: idOf(row["home_location_id"]),
      blockedUntil: until !== null && Date.parse(until) > now() ? until : null, paidBy: null, children, reminders: row["reminders"] !== false, texts: row["texts_ok"] === true,
      toConfirm: following.filter((l) => l.officeConfirmed && !l.guardianProved && !l.ended && l.invitationEnded !== true).map((l) => ({ linkId: l.id, name: l.person.name ?? "", endsAt: l.invitationEndsAt ?? null })),
      member: held.memberships.some((m) => ["active", "paused", "cancelling", "scheduled"].includes(m.status)),
    };
  };

  const bookingsOf = async (rows: Row[], forId: string | null): Promise<Booking[]> => {
    await classes(rows.map((r) => String(r["session_id"])));
    return Promise.all(
      rows.map(async (r): Promise<Booking> => {
        const s = seen.get(String(r["session_id"]));
        const starts = str(r["starts_at"]) ?? s?.startsAt ?? "";
        const way = r["way"];
        return {
          id: String(r["id"]), sessionId: String(r["session_id"]), forId, title: str(r["title"]) ?? s?.title ?? "", startsAt: starts, endsAt: s?.endsAt ?? starts, locationId: String(r["location_id"]), roomId: s?.roomId ?? null,
          way: way === "membership" || way === "pack" || way === "free" ? way : "single", used: null, spot: await spotName(idOf(r["spot_id"])), state: r["state"] as Booking["state"], cancelUntil: str(r["promoted_free_until"]) ?? str(r["cancel_until"]), promoted: yes(r["promoted"]), fee: null,
        };
      }),
    );
  };
  /** What each booking to come was made with, by name: the booking door says it, the rows alone do not. */
  const named = async (list: Booking[], forId: string | null): Promise<Booking[]> => {
    if (!isLive("book") || list.length === 0) return list;
    const { data } = await raw.send<{ data: SheetBooking[] }>("GET", `/public/book/${await ref("bookings")}/mine`, { forId }).catch(() => ({ data: [] as SheetBooking[] }));
    const names = new Map(data.map((b) => [b.id, b.name]));
    return list.map((b) => ({ ...b, used: names.get(b.id) ?? b.used }));
  };
  const around = async (session: Session, forId: string | null): Promise<Around> => {
    const [{ house, spotRows }, rules] = await Promise.all([facts(), all("house_rules")]);
    const person = forId === null ? null : (await me())?.children.find((c) => c.id === forId);
    const rule = rules[0];
    return {
      session, house, age: person?.age ?? null, now: now(), other: (id) => seen.get(id) ?? null,
      spots: spotRows.filter((r) => idOf(r["room_id"]) === session.roomId).map((r) => ({ id: String(r["id"]), name: str(r["name"]) ?? "", row: num(r["row"]) ?? 1, col: num(r["col"]) ?? 1, kind: spotKindOf(r["kind"]) })),
      rules: rule === undefined ? null : { version: num(rule["version"]) ?? 1, body: str(rule["body"]) ?? "", publishedAt: str(rule["published_at"]) ?? "" },
    };
  };
  const sheet = async (sessionId: string, forId: string | null): Promise<Sheet> => (await raw.send<{ data: Sheet }>("GET", `/public/book/${await ref("bookings")}/${encodeURIComponent(sessionId)}`, { forId })).data;
  const classOf = async (id: string): Promise<Session> => {
    await classes([id]);
    const s = seen.get(id);
    if (s === undefined) throw new Refused({ why: "over" });
    return s;
  };
  /** A refusal between the answer and the press, in the screens' words. */
  const refused = async (error: unknown, sessionId: string, forId: string | null): Promise<never> => {
    const r = refusedWith(error);
    if (r === null) throw error;
    await classesOf(r);
    throw new Refused(refusalOf(r, await around(await classOf(sessionId), forId)));
  };

  const classesOf = async (r: SheetRefusal): Promise<void> => {
    if (typeof r.params["session"] === "string") await classes([r.params["session"]]);
  };
  const dropInIdOf = async (session: Session): Promise<string | null> => {
    const type = (await facts()).house.types.find((t) => t.id === session.typeId);
    return type?.dropIn == null ? null : ((await port.prices()).dropIns.find((d) => d.name === type.dropIn!.name)?.id ?? null);
  };

  const membershipViews = async (): Promise<MembershipView[]> => {
    const [mine, prices] = await Promise.all([client.memberships.mine(), port.prices()]);
    return mine.memberships.filter((m) => m.status !== "pending").map((m): MembershipView => {
      const plan = prices.plans.find((p) => p.id === m.plan);
      const day = (at: string | null | undefined) => (at == null ? null : dayIn(at, clock.zone));
      const service = serviceOf(m.service);
      const actions = m.actions.flatMap((a): MembershipView["actions"] => (a === "manage" || a === "cancel" || a === "undo-cancel" || a === "withdraw" || a === "accept-price" || a === "pay" ? [a] : []));
      const from = m.renewsAt === null ? null : dayIn(m.renewsAt, clock.zone);
      return {
        id: m.id, planId: m.plan, plan: plan?.name ?? "", forName: null, state: STATES[m.status] ?? "active", price: plan?.price ?? 0, joinedAt: m.startedAt, startsOn: null, firstCharge: null,
        paidThrough: day(m.paidThrough), endsOn: day(m.endsAt), cancelledAt: null, minimumEnds: null, minimumOver: false, service, mandate: null, renewalDay: from === null ? null : Number(from.slice(8)), pause: null,
        priceOffer: m.priceOffer == null ? null : { from: Number(m.priceOffer.previous), to: Number(m.priceOffer.amount), on: dayIn(m.priceOffer.from, clock.zone), askedAt: m.startedAt },
        // Adminium says whether it can be withdrawn from; the day is counted from when it was made.
        actions, withdrawUntil: m.actions.includes("withdraw") ? (day(m.coolingOffUntil) ?? addDays(dayIn(m.startedAt, clock.zone), WITHDRAW_DAYS)) : null,
      };
    });
  };
  const bought = async (): Promise<{ packs: PackView[]; receipts: Receipt[] }> => {
    const [orders, lines] = await Promise.all([all("orders"), all("order_lines")]);
    const paid = orders.filter((o) => o["paid_at"] != null);
    const what = (o: Row) => lines.filter((l) => idOf(l["order_id"]) === String(o["id"])).map((l) => str(l["name"]) ?? "").join(", ");
    return {
      // What is left on a pack is kept by Offers and not readable by its member yet: the wallet lists what was bought.
      packs: paid.flatMap((o) =>
        lines.filter((l) => idOf(l["order_id"]) === String(o["id"]) && l["kind"] === "pack").map((l): PackView => {
          const at = String(o["paid_at"]);
          const until = addDays(dayIn(at, clock.zone), WITHDRAW_DAYS);
          const open = o["state"] === "paid" && !yes(o["no_right"]) && until >= today();
          return { id: String(l["id"]), name: str(l["name"]) ?? "", forName: null, from: null, classes: num(l["classes"]) ?? 0, left: num(l["classes"]) ?? 0, usableFrom: null, until: null, boughtAt: at, orderId: String(o["id"]), withdrawUntil: open ? until : null, state: o["state"] === "withdrawn" ? "withdrawn" : o["state"] === "paid" ? "ready" : "ended", endedAt: null };
        }),
      ),
      receipts: paid.map((o): Receipt => ({ id: String(o["id"]), what: what(o), flatFee: false, span: null, forName: null, paidAt: String(o["paid_at"]), service: null, amount: num(o["total"]) ?? 0, document: false })),
    };
  };

  const port: MemberPort = {
    source: "live",
    has: isLive,
    now,
    studio: async (): Promise<Studio> => studioOf((await client.list<Row>(await ref("settings"), { limit: 1 })).data[0] ?? {}, clock.zone, clock.currency),
    house: async () => (await facts()).house,
    sessions: async (from, to) => {
      // A day more on each side: the filter is on instants, the week on the studio's days.
      const rows = await all("sessions", { where: { and: [{ column: "starts_at", op: "gte", value: `${addDays(from, -1)}T00:00:00Z` }, { column: "starts_at", op: "lt", value: `${addDays(to, 2)}T00:00:00Z` }] } });
      const list = rows.map(sessionOf).filter((s) => { const d = dayIn(s.startsAt, clock.zone); return d >= from && d <= to; });
      for (const s of list) seen.set(s.id, s);
      return list.sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.roomId.localeCompare(b.roomId));
    },
    prices: async (): Promise<PriceList> => {
      const names = ["membership_plans", "plan_class_types", "plan_locations", "pack_products", "pack_product_locations", "class_groups", "class_types", "drop_ins"] as const;
      const [membership_plans, plan_class_types, plan_locations, pack_products, pack_product_locations, class_groups, class_types, drop_ins] = (await Promise.all(names.map((t) => all(t)))) as [Row[], Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
      const online = await client.payments.available().then((a) => a.online, () => false);
      return { plans: plansOf({ membership_plans, plan_class_types, plan_locations }), packs: packsOf({ pack_products, pack_product_locations, class_groups, class_types }), dropIns: dropInsOf(drop_ins), services: [], payOnline: online, giftCardYears: null };
    },
    legal: async (): Promise<LegalShelf> => {
      const { texts, version, publishedAt } = await client.legal();
      return Object.fromEntries((Object.entries(LEGAL) as [LegalKind, keyof typeof texts][]).flatMap(([kind, key]) => { const t = texts[key]; return t === undefined || t.body.trim() === "" ? [] : [[kind, { body: t.body, version, publishedAt, language: t.language ?? null }]]; }));
    },

    me,
    sendCode: async (email, lang) => void (await client.requestLink({ email: email.trim(), lang }).catch(signInError)),
    checkCode: async (email, code, keep) => {
      const r = await client.verifyLinkCode({ email: email.trim(), code: code.replace(/\s/g, ""), ...(keep ? { remember: true } : {}) }).catch(signInError);
      return r.ok ? { ok: true } : { ok: false, triesLeft: r.triesLeft };
    },
    openLink: async (token) => (await client.openLink(token).catch(signInError)) !== false,
    ageAsked: async () => false,
    confirmAge: async () => wait("age"),
    signOut: (everywhere) => (everywhere ? client.signOutEverywhere() : client.signOut()),

    bookings: async () => {
      const [mine, following] = await Promise.all([all("bookings"), links()]);
      const theirs = await Promise.all(following.map(async (l) => named(await bookingsOf(await ofChild("bookings", l.person.key), l.person.key), l.person.key)));
      return [...(await named(await bookingsOf(mine, null), null)), ...theirs.flat()].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    },
    waiting: async () => {
      const [mine, following] = await Promise.all([all("waiting_list"), links()]);
      const rows = [...mine.map((r) => ({ r, forId: null as string | null })), ...(await Promise.all(following.map(async (l) => (await ofChild("waiting_list", l.person.key)).map((r) => ({ r, forId: l.person.key as string | null }))))).flat()].filter(({ r }) => r["state"] === "waiting" || r["state"] === "offered");
      await classes(rows.map(({ r }) => String(r["session_id"])));
      return rows.flatMap(({ r, forId }): Waiting[] => {
        const s = seen.get(String(r["session_id"]));
        if (s === undefined || Date.parse(s.startsAt) <= now()) return [];
        return [{ id: String(r["id"]), sessionId: s.id, forId, position: num(r["position"]) ?? 0, of: s.waiting, state: r["state"] === "offered" ? "offered" : "waiting", offerUntil: str(r["offer_until"]), spot: null, cutoffAt: null, uses: null, way: null, freeUntil: null }];
      });
    },
    mayBook: async (sessionId, forId): Promise<BookAnswer> => {
      need("book");
      const session = await classOf(sessionId);
      const s = await sheet(sessionId, forId);
      if (s.refusal !== null) await classesOf(s.refusal);
      return answerOf(s, await around(session, forId), forId, await dropInIdOf(session));
    },
    sign: async () => wait("sign"),
    book: async (input) => {
      need("book");
      if ("pack" in input.with) wait("sell");
      const way = "holding" in input.with ? { id: input.with.holding } : { way: "single" };
      const held = "holding" in input.with ? (await sheet(input.sessionId, input.forId)).ways.find((w) => w.id === (input.with as { holding: string }).holding) : undefined;
      try {
        const { data } = await raw.send<{ data: { booking: Row; payUrl?: string | null } }>("POST", `/public/book/${await ref("bookings")}/${encodeURIComponent(input.sessionId)}`, {
          body: { ...way, ...(held === undefined ? {} : { way: held.way }), ...(input.spotId === null ? {} : { spot: input.spotId }), ...(input.price === null ? {} : { total: input.price.toFixed(2) }), key: input.key }, forId: input.forId,
        });
        if (data.payUrl != null) return { kind: "pay", url: data.payUrl };
        return { kind: "booked", booking: (await bookingsOf([{ session_id: input.sessionId, ...data.booking }], input.forId))[0]! };
      } catch (error) {
        return refused(error, input.sessionId, input.forId);
      }
    },
    joinList: async (sessionId, forId, key) => {
      need("list");
      const s = await classOf(sessionId);
      try {
        const { data } = await raw.send<{ data: { place: Row; position: number; uses: { way: "membership" | "pack"; name: string } | null; cutoff: string | null } }>("POST", `/public/book/${await ref("bookings")}/${encodeURIComponent(sessionId)}/wait`, { body: { key }, forId });
        return { id: String(data.place["id"]), sessionId, forId, position: data.position, of: Math.max(s.waiting + 1, data.position), state: "waiting", offerUntil: null, spot: null, cutoffAt: data.cutoff, uses: data.uses?.name ?? null, way: data.uses?.way ?? null, freeUntil: null };
      } catch (error) {
        return refused(error, sessionId, forId);
      }
    },
    leaveList: async (place) => {
      need("list");
      await raw.send("DELETE", `/public/book/${await ref("bookings")}/${encodeURIComponent(place.sessionId)}/wait`, { forId: place.forId });
    },
    mayCancel: async (booking) => {
      need("book");
      const answer = cancelOf(await sheet(booking.sessionId, booking.forId));
      if (answer === null) throw new Refused({ why: "over" });
      return answer;
    },
    cancel: async (booking, answer, reasonToShow) => {
      need("book");
      try {
        const { data } = await raw.send<{ data: { gaveBack: { kind: string; by: "adminium" | "studio" } | null } }>("POST", `/public/book/${await ref("bookings")}/${encodeURIComponent(booking.sessionId)}/cancel`, { body: { accept: answer.outcome === "free" ? "free" : "late", ...(reasonToShow ? { reasonToShow: true } : {}) }, forId: booking.forId });
        return { byStudio: data.gaveBack?.by === "studio" };
      } catch (error) {
        if (refusedWith(error)?.reason === "late") throw new Late(await port.mayCancel(booking));
        return refused(error, booking.sessionId, booking.forId);
      }
    },
    saveBorn: async () => wait("age"),
    offer: async (sessionId) => {
      need("list");
      const s = await sheet(sessionId, null);
      const session = await classOf(sessionId);
      const answer = answerOf(s, await around(session, null), null, await dropInIdOf(session));
      const until = s.list?.offer?.until ?? null;
      if (until === null) return s.booking !== null || s.list?.position == null ? null : { sessionId, state: "late", offeredAt: null, until: null, spot: null, holding: null, dropIn: null, cancel: answer.cancel };
      return { sessionId, state: Date.parse(until) <= now() ? "late" : "open", offeredAt: null, until, spot: null, holding: answer.holdings[0] ?? null, dropIn: answer.buy.dropIn, cancel: answer.cancel };
    },
    takeOffer: async (sessionId) => {
      const offer = await port.offer(sessionId);
      if (offer === null || offer.state === "late") return { kind: "late" };
      const way = offer.holding !== null ? { holding: offer.holding.key } : offer.dropIn !== null ? { dropIn: offer.dropIn.id } : null;
      if (way === null) return { kind: "taken" };
      try {
        const done = await port.book({ sessionId, forId: null, with: way, spotId: null, price: offer.holding === null ? (offer.dropIn?.price ?? null) : null, key: `take-offer-${sessionId}-${String(offer.until === null ? 0 : Date.parse(offer.until))}` });
        return done.kind === "pay" ? done : { ...done, paid: null };
      } catch (error) {
        if (error instanceof Refused && error.refusal.why === "full") return { kind: "taken" };
        throw error;
      }
    },
    passOffer: async (sessionId) => {
      need("list");
      await raw.send("DELETE", `/public/book/${await ref("bookings")}/${encodeURIComponent(sessionId)}/wait`);
    },
    pass: async () => wait("pass"),
    feed: async () => wait("feed"),
    resetFeed: async () => wait("feed"),

    wallet: async (): Promise<Wallet> => {
      const [memberships, { packs, receipts }, fees, owed, withdrawals] = await Promise.all([membershipViews(), bought(), all("fees"), all("owed"), all("withdrawals").catch(() => [] as Row[])]);
      return {
        memberships, packs, receipts: receipts.sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
        fees: fees.filter((f) => f["state"] === "unpaid").map((f): FeeView => ({ id: String(f["id"]), title: str(f["title"]) ?? "", classAt: String(f["class_at"]), amount: num(f["due"]) ?? num(f["amount"]) ?? 0, state: "unpaid", sentAt: str(f["asked_at"]), waiveUntil: null })),
        owed: owed.filter((o) => o["state"] === "unpaid").map((o): OwedView => ({ id: String(o["id"]), amount: num(o["had"]) ?? num(o["amount"]) ?? 0, bankCharge: num(o["bank_charge"]) ?? 0, total: num(o["due"]) ?? num(o["amount"]) ?? 0, period: str(o["created_at"])?.slice(0, 10) ?? null })),
        withdrawals: withdrawals.map((w): Withdrawn => ({ id: String(w["id"]), what: str(w["what"]) ?? "", receivedAt: String(w["received_at"]), used: num(w["classes_used"]), of: num(w["classes_sold"]), paid: (num(w["refund"]) ?? 0) + (num(w["kept"]) ?? 0), refund: num(w["refund"]) ?? 0, refundBy: dayIn(String(w["refund_by"]), clock.zone), refundedAt: str(w["refunded_at"]), sentTo: null })),
      };
    },
    mayPause: async (membershipId) => {
      need("pause");
      const m = (await membershipViews()).find((x) => x.id === membershipId);
      const policy = (await port.prices()).plans.find((p) => p.id === m?.planId)?.pause;
      if (policy == null) throw new Refused({ why: "ask" });
      const periods = Array.from({ length: policy.max - policy.min + 1 }, (_, i) => policy.min + i);
      const asked = await Promise.all(periods.map(async (n) => ({ n, a: (await raw.send<{ data: PausePreview }>("POST", `/public/memberships/${encodeURIComponent(membershipId)}/pause-preview`, { body: { periods: n } })).data })));
      const first = asked[0]!.a;
      return { membershipId, perYear: policy.perYear, left: first.left, startsOn: first.from, fee: first.fee === null ? null : Number(first.fee), noticeDays: policy.noticeDays, movesTerm: first.minimumEnds !== first.minimumEndsAfter, lengths: asked.map(({ n, a }) => ({ periods: n, until: a.until, minimumEnds: a.minimumEndsAfter })) };
    },
    pause: async (membershipId, periods) => {
      need("pause");
      const { data } = await raw.send<{ data: PausePreview }>("POST", `/public/memberships/${encodeURIComponent(membershipId)}/pause-preview`, { body: { periods } });
      return (await raw.send<{ data: { url: string | null } }>("POST", `/public/memberships/${encodeURIComponent(membershipId)}/pause`, { body: { periods, quote: data.quote } })).data;
    },
    // Silence keeps the old price: only a yes is sent.
    answerPrice: async (membershipId, accept) => {
      if (accept) await client.memberships.acceptPrice(membershipId);
    },
    manage: (membershipId) => client.memberships.manage(membershipId),
    keep: (membershipId) => client.memberships.undoCancel(membershipId),
    pay: async (what) => ({ url: (await client.payments.start(await ref("fee" in what ? "fees" : "owed"), "fee" in what ? what.fee : what.owed)).payUrl }),
    receipt: async () => {
      throw new Error("no document");
    },
    joinTerms: async (input) => wait("plan" in input.what ? "join" : "sell"),
    join: async (input) => wait("plan" in input.what ? "join" : "sell"),

    cancelContract: async (form, language) => {
      // Adminium knows a plan by its key, the person by its name. What names none of them is sent as typed: the studio
      // is then asked to look, and nothing is guessed.
      const plans = form.contract === "" ? [] : await port.prices().then((x) => x.plans, () => [] as Plan[]);
      const contract = contractOf(form.contract, plans);
      const receipt = await client.memberships.cancelForm({ kind: form.kind, name: form.name, email: form.email, locale: language, ...(form.reason === null ? {} : { reason: form.reason }), ...contract, ...(form.endsOn === null ? {} : { endsOn: form.endsOn }) });
      return { ...form, receivedAt: receipt.receivedAt, sentTo: receipt.sentTo };
    },
    withdrawable: async (): Promise<Withdrawable[]> => {
      if (!(await signedIn())) return [];
      const wallet = await port.wallet();
      const paid = new Map(wallet.receipts.map((r) => [r.id, r.amount]));
      return [
        ...wallet.memberships.filter((m) => m.withdrawUntil !== null).map((m): Withdrawable => ({ kind: "membership", id: m.id, name: m.plan, madeAt: m.joinedAt, price: m.price, until: m.withdrawUntil! })),
        ...wallet.packs.filter((p) => p.withdrawUntil !== null && p.orderId !== null).map((p): Withdrawable => ({ kind: "pack", id: p.orderId!, name: p.name, madeAt: p.boughtAt, price: paid.get(p.orderId!) ?? 0, until: p.withdrawUntil! })),
      ];
    },
    withdraw: async (what, name, email, language) => {
      if (what.kind === "membership") {
        await client.memberships.withdraw(what.id);
        return { receivedAt: new Date(now()).toISOString(), what: what.name, used: null, of: null, paid: null, refund: null, sentTo: email };
      }
      const { withdrawal, refund } = await client.payments.withdraw(await ref("orders"), what.id, { legal: { name, email, language } });
      return { receivedAt: str(withdrawal["received_at"]) ?? new Date(now()).toISOString(), what: what.name, used: num(withdrawal["classes_used"]), of: num(withdrawal["classes_sold"]), paid: what.price, refund: refund === null ? null : Number(refund), sentTo: str(withdrawal["email"]) ?? email };
    },
    withdrawNotice: async (notice, language, key) => {
      try {
        const row = await client.create<Row>(await ref("withdrawal_notices", "create"), { name: notice.name, order_ref: notice.contract, scope: "all", email: notice.email, language, client_key: key });
        return { ...notice, number: str(row["number"]), receivedAt: str(row["received_at"]) ?? new Date(now()).toISOString() };
      } catch (error) {
        if (error instanceof PublicApiError && (error.status === 429 || error.code === "PUBLIC_LIMIT_REACHED" || error.code === "PUBLIC_RATE_LIMITED")) throw new TooMany();
        throw error;
      }
    },
    proof: async () => wait("proof"),
    sendProof: async () => wait("proof"),

    account: async () => {
      const [rules, signatures] = await Promise.all([all("house_rules"), all("rule_signatures")]);
      const rule = rules[0];
      const version = num(rule?.["version"]);
      const mine = signatures.find((s) => num(s["version"]) === version);
      return { rules: rule === undefined || version === null ? null : { version, from: str(rule["published_at"]) ?? "", signedAt: str(mine?.["signed_at"]), body: str(rule["body"]) ?? "" }, health: null, keptSignedIn: (await client.devices().catch(() => [])).some((d) => d.current) };
    },
    saveDetails: async (details) => {
      const mine = await me();
      if (mine === null) throw new SignInError("other");
      await client.update(await ref("people", "update"), mine.id, { name: details.name.trim(), phone: details.phone, home_location_id: details.homeLocationId });
    },
    saveMessages: async (m) => {
      const mine = await me();
      if (mine !== null) await client.update(await ref("people", "update"), mine.id, { reminders: m.reminders, texts_ok: m.texts, phone: m.phone });
    },
    saveLanguage: async (language) => {
      const mine = await me();
      if (mine !== null) await client.update(await ref("people", "update"), mine.id, { language });
    },
    saveHealth: async () => wait("health"),
    dropHealth: async () => wait("health"),
    download: async () => {
      const file = await client.downloadMyData().catch(fresh);
      return { blob: file.blob, filename: file.filename ?? "my-data.zip" };
    },
    erase: async () => ({ kept: (await client.forgetMe().catch(fresh)).keptBalances }),
    addChild: async () => wait("family"),
    confirmChild: async (linkId) => void (await raw.send("POST", `/public/guardians/${encodeURIComponent(linkId)}/prove`).catch(fresh)),
    inviteTeen: async () => wait("family"),
    inviteGuardian: async () => wait("family"),
  };
  return port;
}

/** "Kids Dance · Paula", typed: the plan it names, and the first name of whoever it is for. */
export function contractOf(typed: string, plans: readonly Pick<Plan, "id" | "name">[]): { plan?: string; member?: string } {
  const flat = (x: string) => x.replace(/\s+/g, " ").trim().toLowerCase();
  const byName = (x: string) => plans.find((p) => flat(p.name) === flat(x));
  if (typed.trim() === "") return {};
  const whole = byName(typed);
  if (whole !== undefined) return { plan: whole.id };
  const cut = typed.lastIndexOf("·");
  const plan = cut < 0 ? undefined : byName(typed.slice(0, cut));
  const member = typed.slice(cut + 1).trim();
  if (plan === undefined || member === "" || cancelFieldProblem("member", member, false) !== null) return { plan: typed.trim() };
  return { plan: plan.id, member };
}

/** Adminium wants a sign-in from minutes ago before it hands out or empties somebody's data. */
function fresh(error: unknown): never {
  if (error instanceof PublicApiError && error.code === "PUBLIC_CODE_STEP_UP") throw new SignInError("step-up");
  throw error;
}

/** Whether an error says the studio can't be reached, rather than that it said no. */
export function unreachable(error: unknown): boolean {
  if (error instanceof PublicApiError) return error.isTransient || error.code === "PUBLIC_NETWORK_UNAVAILABLE";
  if (error instanceof DoorError) return error.status >= 500;
  return error instanceof TypeError || (error instanceof Error && error.message === "offline");
}
export { firstOf };
