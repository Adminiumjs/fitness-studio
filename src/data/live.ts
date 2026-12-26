/**
 * The member side on a live install: Adminium's public client on the studio's browser key, as the signed-in member.
 *
 * Reads go through the entries of `src/manifest/public.ts`. A door that waits (`doors.ts`) throws `WaitingDoor` and its
 * part is not drawn; the calls behind it are written to the door's published shape, so opening it is one line there.
 */
import { cancelFieldProblem } from "@adminiumjs/legal-kit";
import { pictureUrl, PublicApiError, type PublicClient, type PublicMembership, type PublicMembershipPlan, type PublicRefConfig } from "@adminiumjs/public-client";

import { addDays, dayIn, lastDayIn } from "../i18n/format.ts";
import { yearsOn } from "../lib/age.ts";
import { addMonths } from "../lib/months.ts";
import { answerOf, cancelOf, refusalOf, refusedWith, uncounted, type Around, type Sheet, type SheetBooking, type SheetRefusal } from "./answers.ts";
import { isLive, type DoorId } from "./doors.ts";
import { healthOf } from "./health.ts";
import {
  firstOf, Late, NotWithdrawn, Refused, SignInError, TooMany, WaitingDoor,
  type BookAnswer, type Booking, type Child, type HealthView, type JoinDates, type JoinTerms, type LinkAsk, type Pass, type FeeView, type House, type LegalKind, type LegalShelf, type Me, type MemberPort, type MembershipState, type MembershipView, type OwedView, type PackView, type Plan, type PriceList, type Receipt,
  type ProofPage, type Service, type Session, type SignInProblem, type Studio, type Waiting, type Wallet, type Withdrawable, type Withdrawn,
  Changed,
} from "./port.ts";
import { payingRefused, PayingUnread, StillPaying, stillPaying } from "./paying.ts";
import { dropInsOf, houseOf, idOf, num, packsOf, PACK_SALE, plansOf, sessionOf, spotKindOf, str, studioOf, typedPicture, yes, type PictureOf, type Row } from "./rows.ts";
import { DoorError, type Raw } from "./raw.ts";

/** At most this many pages of one list: a studio's classes for a few weeks, never a city's. */
const MOST_PAGES = 20;
/** Adminium names a table's entry for the key `<app>_<table>`, with what tells two entries of one table apart after it. */
export function refOf(refs: Readonly<Record<string, PublicRefConfig>>, table: string, action: "read" | "create" | "update", shows?: string, takes?: string): string {
  if (refs[table] !== undefined) return table;
  const pattern = new RegExp(`(?:^|_)${table}(?:_(?:claimed|verified|unlocked))?(?:_\\d+)?$`);
  const fits = Object.entries(refs).filter(([ref, r]) => pattern.test(ref) && r.actions.includes(action) && (shows === undefined || r.expose.includes(shows)) && (takes === undefined || r.writable.includes(takes)));
  // `pack_products` ends as `products` would: the shortest name is the table's own, and the first of several entries.
  return fits.sort((a, b) => a[0].length - b[0].length || a[0].localeCompare(b[0]))[0]?.[0] ?? table;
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
const SHOWN = ["pause", "pay-pause", "resume", "manage", "cancel", "undo-cancel", "withdraw", "accept-price", "pay"] as const;
const LEGAL: Record<LegalKind, string> = { notice: "legal_notice", privacy: "privacy", terms: "terms", withdrawal: "withdrawal_info", accessibility: "accessibility" };
const WITHDRAW_DAYS = 14;
/** Without the wish to start at once: the day of the contract is not counted, and the fourteenth runs to its end. */
const START_DAYS = 15;
/** Which legal texts were agreed to, where the studio published none: the contract's own words on the page. */
const NO_TEXTS = "0";
/** Offers' own entry for what a holder has left: named in no list of the key's, and asked for by its full name. */
const PACKS_HELD = "offers_vouchers_verified";
const reasonOf = (error: unknown): string | null => (error instanceof PublicApiError || error instanceof DoorError ? String((error instanceof DoorError ? error.details : error.params)["reason"] ?? "") || null : null);
/** A no of a family's or a buyer's door, told apart from a line that broke. */
/** The later of two moments: a class moved to another day has its own free time again, beside the one a place from the list was given. */
const laterOf = (a: string | null, b: string | null): string | null => (a === null || (b !== null && Date.parse(b) > Date.parse(a)) ? b : a);
const said = (error: unknown): never => {
  if (error instanceof PublicApiError && error.code === "PUBLIC_CODE_STEP_UP") throw new SignInError("step-up");
  if (error instanceof PublicApiError && error.code === "PUBLIC_LIMIT_REACHED") throw new TooMany();
  if (error instanceof PublicApiError && !error.isTransient && error.status >= 400 && error.status < 500) throw new Refused(reasonOf(error) === "age-unknown" ? { why: "born" } : { why: "ask" }, error);
  throw error;
};

/** Why a withdrawal wasn't made, where Adminium says it. */
const notWithdrawn = (error: unknown): never => {
  if (error instanceof PublicApiError && error.code === "PUBLIC_SLOT_BUSY") throw new NotWithdrawn("busy", error);
  if (error instanceof PublicApiError && error.code === "PUBLIC_MEMBERSHIP_REFUSED" && ["not-now", "right-ended"].includes(String(reasonOf(error)))) throw new NotWithdrawn("closed", error);
  if (error instanceof PublicApiError && error.code === "PUBLIC_WITHDRAW_REFUSED") throw new NotWithdrawn(reasonOf(error) === "already" ? "already" : "closed", error);
  throw error;
};

/** What the studio shows everybody: it changes by the week, not by the minute. */
const SHELF = new Set(["settings", "locations", "rooms", "spots", "class_types", "class_groups", "drop_ins", "instructors", "closures", "membership_plans", "plan_class_types", "plan_locations", "pack_products", "house_rules"]);
const SHELF_MS = 180_000;
const OWN_MS = 2_000;
/** The port's questions; every other call of it changes something. */
const READS = new Set(["has", "now", "me", "studio", "house", "sessions", "prices", "legal", "ageAsked", "bookings", "waiting", "mayBook", "mayCancel", "offer", "pass", "feed", "wallet", "mayPause", "receipt", "joinTerms", "withdrawable", "proof", "account", "health", "download"]);

export function liveSource(client: PublicClient, raw: Raw, clock: { zone: string; offsetMs: number; currency: string | null; plans?: PublicMembershipPlan[] }): MemberPort {
  let refs: Promise<Readonly<Record<string, PublicRefConfig>>> | null = null;
  const ref = async (table: string, action: "read" | "create" | "update" = "read", shows?: string, takes?: string) => refOf(await (refs ??= client.config().then((c) => c.refs)), table, action, shows, takes);
  /**
   * What several parts of one screen ask at the same moment is asked once: Adminium answers a visitor 120 reads a minute.
   * What the studio publishes is kept a few minutes, what is somebody's own two seconds, and nothing past a change of theirs.
   */
  const kept = new Map<string, { until: number; value: Promise<unknown> }>();
  const share = <T>(key: string, ms: number, ask: () => Promise<T>): Promise<T> => {
    const found = kept.get(key);
    if (found !== undefined && found.until > Date.now()) return found.value as Promise<T>;
    const value = ask();
    kept.set(key, { until: Date.now() + ms, value });
    value.catch(() => { if (kept.get(key)?.value === value) kept.delete(key); });
    return value;
  };
  const forgetAll = () => { for (const key of kept.keys()) if (!key.startsWith("shelf ")) kept.delete(key); };
  /** How a picture of a visitor's is asked for on this install. */
  const pictures = async (): Promise<PictureOf> => {
    const [config, names] = [await client.config(), new Map<string, string>()];
    for (const table of ["settings", "class_types", "instructors"]) names.set(table, await ref(table));
    return (table, row, column) => pictureUrl(raw.baseUrl, config, names.get(table)!, String(row["id"]), column, row[column]) ?? typedPicture(table, row, column);
  };
  const all = async (table: string, where?: Parameters<PublicClient["list"]>[1], from?: string): Promise<Row[]> => {
    if (where !== undefined) return listed(table, where, from);
    const shelf = from === undefined && SHELF.has(table);
    return [...(await share(`${shelf ? "shelf " : ""}${from ?? table}`, shelf ? SHELF_MS : OWN_MS, () => listed(table, where, from)))];
  };
  const membershipsNow = () => share("memberships", OWN_MS, () => client.memberships.mine());
  const whoIs = () => share("who", 30_000, () => client.signedInAs());
  const listed = async (table: string, where?: Parameters<PublicClient["list"]>[1], from?: string): Promise<Row[]> => {
    const name = from ?? (await ref(table));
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
  /** Children's classes to come, with their times: answered to somebody a link joins to somebody, and to nobody else. */
  const kids = async (): Promise<Row[]> => {
    const family = await links();
    if (family.following.length === 0 && family.followedBy.length === 0) return [];
    // Told to nobody in the page's list of entries, so it is known by its name.
    return all("sessions", undefined, `${await ref("sessions")}_verified`).catch((error: unknown) => {
      if (error instanceof PublicApiError && error.status === 403) return [];
      throw error;
    });
  };
  const need = (door: DoorId): void => {
    if (!isLive(door)) wait(door);
  };
  const signedIn = async () => (await whoIs()) !== null;

  let houseRead: Promise<{ house: House; spots: Around["spots"] & { roomId?: string }[]; spotRows: Row[] }> | null = null;
  const facts = () =>
    (houseRead ??= (async () => {
      const [locations, rooms, spots, class_types, drop_ins, instructors, closures] = (await Promise.all(["locations", "rooms", "spots", "class_types", "drop_ins", "instructors", "closures"].map((t) => all(t)))) as [Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
      return { house: houseOf({ locations, rooms, spots, class_types, drop_ins, instructors, closures }, await pictures()), spots: [], spotRows: spots };
    })().catch((error: unknown) => {
      houseRead = null;
      throw error;
    }));
  const seen = new Map<string, Session>();
  const classes = async (ids: readonly string[]): Promise<void> => {
    const missing = [...new Set(ids)].filter((id) => !seen.has(id));
    if (missing.length === 0) return;
    const open = await all("sessions", { where: { column: "id", op: "in", value: missing } });
    for (const r of open.length === missing.length ? open : [...open, ...(await kids())]) {
      const s = sessionOf(r);
      seen.set(s.id, s);
    }
  };
  const links = async () => (!(await signedIn()) ? { following: [], followedBy: [] } : share("links", OWN_MS, () => client.family.links()).catch(() => ({ following: [], followedBy: [] })));
  const following = async () => (await links()).following.filter((l) => l.reaches);
  const spotName = async (id: string | null) => (id === null ? null : str((await facts()).spotRows.find((s) => String(s["id"]) === id)?.["name"]));
  const me = async (): Promise<Me | null> => {
    const who = await whoIs();
    if (who === null) return null;
    const [row] = (await client.list<Row>(await ref("people"), { limit: 1 })).data;
    if (row === undefined) return null;
    const [family, held, child] = await Promise.all([links(), membershipsNow().catch(() => ({ memberships: [] as PublicMembership[] })), ref("people", "read", "born_on")]);
    const mine = family.following.filter((l) => l.reaches);
    const children = await Promise.all(
      mine.map(async (l): Promise<Child> => {
        const [kid] = (await raw.send<{ data: Row[] }>("GET", `/public/records/${child}?limit=1`, { forId: l.person.key }).catch(() => ({ data: [] as Row[] }))).data;
        const born = str(kid?.["born_on"])?.slice(0, 10) ?? null;
        return { id: l.person.key, name: l.person.name ?? "", born, age: born === null ? null : yearsOn(born, today()), login: l.loginAsked === undefined ? { state: "none" } : { state: "invited", to: l.loginAsked.to, until: l.loginAsked.until }, rulesSignedAt: null };
      }),
    );
    // Somebody who follows them asks for their own yes: a new guardian, or one they had, now that they are of age.
    const asks: LinkAsk[] = [
      ...family.followedBy.filter((l) => !l.ended && ((!l.reaches && l.guardianProved && !l.studentAccepted) || l.endsUnlessAgreed !== undefined)).map((l): LinkAsk => ({ id: l.id, name: l.person.name, until: l.endsUnlessAgreed ?? l.invitationEndsAt ?? null })),
    ];
    const guardian = family.followedBy.find((l) => l.reaches);
    const paidBy = guardian === undefined || (await client.family.age().catch(() => ({ age: "unknown" }))).age !== "minor" ? null : firstOf(guardian.person.name ?? "");
    const until = str(row["blocked_until"]);
    return {
      id: String(row["id"]), name: str(row["name"]) ?? "", email: who.email, phone: str(row["phone"]), language: str(row["language"]), homeLocationId: idOf(row["home_location_id"]),
      blockedUntil: until !== null && Date.parse(until) > now() ? until : null, paidBy, children, asks, reminders: row["reminders"] !== false && row["reminders"] !== 0, texts: yes(row["texts_ok"]),
      toConfirm: family.following.filter((l) => l.officeConfirmed && !l.guardianProved && !l.ended && l.invitationEnded !== true).map((l) => ({ linkId: l.id, name: l.person.name ?? "", endsAt: l.invitationEndsAt ?? null })),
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
          way: way === "membership" || way === "pack" || way === "free" ? way : "single", used: null, spot: await spotName(idOf(r["spot_id"])), state: r["state"] as Booking["state"], cancelUntil: laterOf(str(r["promoted_free_until"]), str(r["cancel_until"])), promoted: yes(r["promoted"]), fee: null,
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
  const around = async (session: Session, forId: string | null, newcomer = false): Promise<Around> => {
    const [{ house, spotRows }, rules, intros] = await Promise.all([facts(), all("house_rules"), newcomer ? port.prices() : null]);
    const person = forId === null ? null : (await me())?.children.find((c) => c.id === forId);
    const rule = rules[0];
    return {
      session, house, intro: intros?.packs.find((p) => p.intro) ?? null, age: person?.age ?? null, now: now(), other: (id) => seen.get(id) ?? null,
      spots: spotRows.filter((r) => idOf(r["room_id"]) === session.roomId).map((r) => ({ id: String(r["id"]), name: str(r["name"]) ?? "", row: num(r["row"]) ?? 1, col: num(r["col"]) ?? 1, kind: spotKindOf(r["kind"]) })),
      rules: rule === undefined ? null : { version: num(rule["version"]) ?? 1, body: str(rule["body"]) ?? "", publishedAt: str(rule["published_at"]) ?? "" },
    };
  };
  const sheet = async (sessionId: string, forId: string | null): Promise<Sheet> => (await raw.send<{ data: Sheet }>("GET", `/public/book/${await ref("bookings")}/${encodeURIComponent(sessionId)}`, { forId })).data;
  /** Where the place on this class's list is: their own, or that of a child they follow. */
  const offered = async (sessionId: string) => {
    const mine = (await port.waiting()).filter((w) => w.sessionId === sessionId);
    const forId = (mine.find((w) => w.state === "offered") ?? mine.find((w) => w.forId === null) ?? mine[0])?.forId ?? null;
    const s = await sheet(sessionId, forId);
    return { forId, sheet: s, me: s.list?.me ?? null };
  };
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
    const [mine, prices, family] = await Promise.all([membershipsNow(), port.prices(), links()]);
    const childName = new Map(family.following.map((l) => [l.person.key, firstOf(l.person.name ?? "")]));
    return mine.memberships.filter((m) => m.status !== "pending").map((m): MembershipView => {
      const plan = prices.plans.find((p) => p.id === m.plan);
      const day = (at: string | null | undefined) => (at == null ? null : dayIn(at, clock.zone));
      // Adminium gives the moment after the last one that is paid: a time that ends at midnight ends on the day before.
      const lastDay = (at: string | null | undefined) => (at == null ? null : lastDayIn(at, clock.zone));
      const service = serviceOf(m.service);
      const actions = m.actions.filter((a): a is MembershipView["actions"][number] => (SHOWN as readonly string[]).includes(a));
      const later = m.status === "scheduled" ? day(m.startsAt) : null;
      const made = dayIn(m.startedAt, clock.zone);
      const begins = day(m.startsAt) ?? made;
      const minimumEnds = plan === undefined || plan.minimum === null ? null : termEnd(plan, begins);
      return {
        id: m.id, planId: m.plan, plan: plan?.name ?? "", forName: m.for == null ? null : (childName.get(m.for) ?? null), state: STATES[m.status] ?? "active", price: plan?.price ?? 0, joinedAt: m.startedAt,
        startsOn: later, firstCharge: later === null || plan === undefined ? null : { amount: plan.price + (service === "paypal" ? 0 : (plan.joiningFee ?? 0)), on: later },
        paidThrough: lastDay(m.paidThrough), endsOn: lastDay(m.endsAt), cancelledAt: null, minimumEnds, minimumOver: minimumEnds !== null && minimumEnds < today(), service, mandate: null, renewalDay: m.renewsAt === null ? null : Number(dayIn(m.renewsAt, clock.zone).slice(8)),
        pause: m.pause == null ? null : { from: dayIn(m.pause.from, clock.zone), until: addDays(dayIn(m.pause.until, clock.zone), -1), fee: m.pause.fee === null ? null : Number(m.pause.fee), paidAt: null, used: null, perYear: plan?.pause?.perYear ?? 0 },
        priceOffer: m.priceOffer == null ? null : { from: Number(m.priceOffer.previous), to: Number(m.priceOffer.amount), on: dayIn(m.priceOffer.from, clock.zone), askedAt: m.startedAt },
        // Adminium says whether it can be withdrawn from; the day is counted from when it was made, or from its later start.
        actions, withdrawUntil: m.actions.includes("withdraw") ? (day(m.coolingOffUntil) ?? later ?? addDays(made, WITHDRAW_DAYS)) : null,
      };
    });
  };
  /** What is left on each pack, by the order line it was sold on. Null: Offers is not there, or tells this person nothing. */
  const packsLeft = async (): Promise<Map<string, Row> | null> => {
    try {
      const rows = await all("vouchers", {}, PACKS_HELD);
      return new Map(rows.filter((r) => PACK_SALE.test(String(r["sale_table"] ?? ""))).map((r) => [String(r["sale_row"]), r]));
    } catch (error) {
      if (error instanceof PublicApiError && (error.status === 404 || error.code === "PUBLIC_SWITCHED_OFF")) return null;
      throw error;
    }
  };
  /** Which of these packs Offers has no count of, by the classes each person booked with a pack. */
  const notKept = async (packs: { line: Row; boughtAt: string }[], children: string[]): Promise<Set<string>> => {
    // One that may have run out by its days is no longer named for that.
    const good = packs.filter(({ line, boughtAt }) => num(line["valid_days"]) === null || addDays(dayIn(boughtAt, clock.zone), num(line["valid_days"])!) >= today());
    if (good.length === 0) return new Set();
    const mine = (await me())?.id ?? "";
    const whose = (line: Row) => idOf(line["for_person_id"]) ?? mine;
    const spent = new Map<string, number>();
    for (const who of new Set(good.map(({ line }) => whose(line)))) {
      if (who !== mine && !children.includes(who)) continue;
      const theirs = who === mine ? await all("bookings") : await ofChild("bookings", who);
      spent.set(who, theirs.filter((b) => b["way"] === "pack" && !["cancelled", "class_cancelled", "lapsed"].includes(String(b["state"]))).length);
    }
    return uncounted(good.map(({ line, boughtAt }) => ({ id: String(line["id"]), for: whose(line), classes: num(line["classes"]) ?? 0, boughtAt })), spent);
  };
  const bought = async (): Promise<{ packs: PackView[]; receipts: Receipt[] }> => {
    const [orders, lines, left, family] = await Promise.all([all("orders"), all("order_lines"), packsLeft(), links()]);
    const childName = new Map(family.following.map((l) => [l.person.key, firstOf(l.person.name ?? "")]));
    const paid = orders.filter((o) => o["paid_at"] != null);
    const linesOf = (o: Row) => lines.filter((l) => idOf(l["order_id"]) === String(o["id"]));
    const unnamed = left === null ? [] : paid.filter((o) => o["state"] === "paid").flatMap((o) => linesOf(o).filter((l) => l["kind"] === "pack" && !left.has(String(l["id"]))).map((line) => ({ line, boughtAt: String(o["paid_at"]) })));
    const unknown = await notKept(unnamed, family.following.map((l) => l.person.key));
    return {
      packs: paid.flatMap((o) =>
        linesOf(o).filter((l) => l["kind"] === "pack").map((l): PackView => {
          const at = String(o["paid_at"]);
          const last = addDays(dayIn(at, clock.zone), WITHDRAW_DAYS);
          const open = o["state"] === "paid" && !yes(o["no_right"]) && last >= today();
          const of = num(l["classes"]) ?? 0;
          const held = left?.get(String(l["id"]));
          // Paid, and no longer among the packs that can pay: nothing is left on it, or it was given back. Or Offers never had it.
          const rest = left === null || unknown.has(String(l["id"])) ? null : held === undefined ? 0 : (num(held["uses_left"]) ?? num(held["uses_total"]) ?? of);
          const from = str(held?.["usable_from"])?.slice(0, 10) ?? null;
          const until = str(held?.["expires_on"])?.slice(0, 10) ?? null;
          const places = str(held?.["only_at"] ?? l["only_at"]);
          const state = o["state"] === "withdrawn" ? "withdrawn" : o["state"] !== "paid" || (until !== null && until < today()) ? "ended" : unknown.has(String(l["id"])) ? "unknown" : rest === 0 ? "used" : from !== null && from > today() ? "waiting" : "ready";
          return { id: String(l["id"]), name: str(l["name"]) ?? "", forName: childName.get(idOf(l["for_person_id"]) ?? "") ?? null, from: null, classes: of, left: rest, places: places === null ? null : places.split(",").map((x) => x.trim()), usableFrom: state === "waiting" ? from : null, until, boughtAt: at, orderId: String(o["id"]), withdrawUntil: open ? last : null, state, endedAt: null };
        }),
      ),
      receipts: paid.map((o): Receipt => ({ id: String(o["id"]), what: linesOf(o).map((l) => str(l["name"]) ?? "").join(", "), flatFee: false, span: null, forName: null, paidAt: String(o["paid_at"]), service: null, amount: num(o["total"]) ?? 0, document: false })),
    };
  };

  /** Which house rules are asked for now, and when this person signed them. */
  const rulesFor = async (forId: string | null): Promise<{ rule: Row | undefined; signedAt: string | null }> => {
    const [[rule], signed] = await Promise.all([all("house_rules"), forId === null ? all("rule_signatures") : ofChild("rule_signatures", forId)]);
    return { rule, signedAt: rule === undefined ? null : str(signed.find((x) => num(x["version"]) === num(rule["version"]))?.["signed_at"]) };
  };
  /** Whether a payment can be started online now. Not known is not offered. */
  const payOnline = () => share("shelf pay", 60_000, () => client.payments.available()).then((a) => a.online, () => false);
  const legalVersion = async () => {
    const { version } = await client.legal();
    return version === null ? null : String(version);
  };
  /** One key a purchase until it is paid for: pressed twice, or tried again after a line that broke, it is one order. */
  const keys = new Map<string, string>();
  const made = new Map<string, string>();
  const keyOf = (what: string) => keys.get(what) ?? (keys.set(what, crypto.randomUUID()), keys.get(what)!);
  const payFor = async (order: string) => ({ kind: "pay" as const, url: (await client.payments.start(await ref("orders"), order).catch(said)).payUrl });
  const buyPack = async (pack: string, forId: string | null, early: boolean): Promise<Awaited<ReturnType<typeof payFor>>> => {
    const version = await legalVersion();
    const said_ = { early_use: early, knows_used_up: early, ...(version === null ? {} : { legal_version: version }) };
    const what = `${pack}/${forId ?? ""}/${String(early)}`;
    // Bought on this page before, and over by now (paid, let go, its payment came back): this is another purchase.
    if (keys.has(what) && made.has(what) && (await all("orders")).some((o) => String(o["id"]) === made.get(what) && o["state"] !== "open")) keys.delete(what);
    const key = keyOf(what);
    if (forId === null) {
      const { data } = await client.createTree<Row>(await ref("orders", "create"), { values: { ...said_, client_key: key }, children: { order_lines: [{ values: { pack_product_id: pack } }] } }).catch(said);
      made.set(what, String(data["id"]));
      return payFor(String(data["id"]));
    }
    // For a child, the order names the child and the pack; Adminium stamps the guardian and puts the line on it.
    const { data } = await raw.send<{ data: Row }>("POST", `/public/records/${await ref("orders", "create", undefined, "child_pack_id")}`, { body: { values: { ...said_, client_key: key, child_pack_id: pack } }, forId }).catch((error: unknown) => {
      if (error instanceof DoorError && error.status < 500) throw new Refused(reasonOf(error) === "age-unknown" ? { why: "born" } : { why: "ask" }, error);
      throw error;
    });
    made.set(what, String(data["id"]));
    // Its price is on it a moment later.
    for (let n = 0; n < 40; n += 1) {
      const order = (await all("orders")).find((o) => String(o["id"]) === String(data["id"]));
      if ((num(order?.["total"]) ?? 0) > 0) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    return payFor(String(data["id"]));
  };

  const port: MemberPort = {
    source: "live",
    has: isLive,
    now,
    studio: async (): Promise<Studio> => studioOf((await client.list<Row>(await ref("settings"), { limit: 1 })).data[0] ?? {}, clock.zone, clock.currency, await pictures()),
    house: async () => (await facts()).house,
    sessions: async (from, to) => {
      // A day more on each side: the filter is on instants, the week on the studio's days.
      const [open, children] = await Promise.all([all("sessions", { where: { and: [{ column: "starts_at", op: "gte", value: `${addDays(from, -1)}T00:00:00Z` }, { column: "starts_at", op: "lte", value: `${addDays(to, 1)}T23:59:59Z` }] } }), kids()]);
      const rows = [...open, ...children];
      const list = rows.map(sessionOf).filter((s) => { const d = dayIn(s.startsAt, clock.zone); return d >= from && d <= to; });
      for (const s of list) seen.set(s.id, s);
      return list.sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.roomId.localeCompare(b.roomId));
    },
    prices: async (): Promise<PriceList> => {
      const names = ["membership_plans", "plan_class_types", "plan_locations", "pack_products", "class_groups", "class_types", "drop_ins"] as const;
      const [membership_plans, plan_class_types, plan_locations, pack_products, class_groups, class_types, drop_ins] = (await Promise.all(names.map((t) => all(t)))) as [Row[], Row[], Row[], Row[], Row[], Row[], Row[]];
      const online = await payOnline();
      return { plans: plansOf({ membership_plans, plan_class_types, plan_locations }), packs: packsOf({ pack_products, class_groups, class_types }), dropIns: dropInsOf(drop_ins), services: [], payOnline: online, giftCardYears: null };
    },
    legal: async (): Promise<LegalShelf> => {
      const { texts, version, publishedAt } = await client.legal();
      return Object.fromEntries((Object.entries(LEGAL) as [LegalKind, keyof typeof texts][]).flatMap(([kind, key]) => { const t = texts[key]; return t === undefined || t.body.trim() === "" ? [] : [[kind, { body: t.body, version, publishedAt, language: t.language ?? null }]]; }));
    },

    me,
    sendCode: async (email, lang) => {
      // Somebody new gets their person first; nobody is told which addresses had one. Asked too often, the code is asked for all the same.
      await client.create(await ref("sign_ups", "create"), { email: email.trim(), language: lang }).catch((error: unknown) => {
        if (error instanceof PublicApiError && error.code === "PUBLIC_NETWORK_UNAVAILABLE") signInError(error);
      });
      await client.requestLink({ email: email.trim(), lang }).catch(signInError);
    },
    checkCode: async (email, code, keep) => {
      const r = await client.verifyLinkCode({ email: email.trim(), code: code.replace(/\s/g, ""), ...(keep ? { remember: true } : {}) }).catch(signInError);
      return r.ok ? { ok: true } : { ok: false, triesLeft: r.triesLeft };
    },
    openLink: async (token) => (await client.openLink(token).catch(signInError)) !== false,
    ageAsked: async () => false,
    confirmAge: async () => undefined,
    signOut: (everywhere) => (everywhere ? client.signOutEverywhere() : client.signOut()),

    bookings: async () => {
      const [mine, kidsLinks] = await Promise.all([all("bookings"), following()]);
      const theirs = await Promise.all(kidsLinks.map(async (l) => named(await bookingsOf(await ofChild("bookings", l.person.key), l.person.key), l.person.key)));
      return [...(await named(await bookingsOf(mine, null), null)), ...theirs.flat()].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    },
    waiting: async () => {
      const at = await ref("bookings");
      const [mine, kidsLinks] = await Promise.all([client.book.waiting(at), following()]);
      const rows = [...mine.map((r) => ({ r, forId: null as string | null })), ...(await Promise.all(kidsLinks.map(async (l) => (await client.book.waiting(at, { for: l.person.key })).map((r) => ({ r, forId: l.person.key as string | null }))))).flat()];
      await classes(rows.map(({ r }) => r.session));
      return Promise.all(rows.map(async ({ r, forId }): Promise<Waiting> => {
        const way = r.uses?.way;
        return { id: `${r.session}/${forId ?? ""}`, sessionId: r.session, forId, position: r.position, of: Math.max(seen.get(r.session)?.waiting ?? 0, r.position), state: r.state, offerUntil: r.offer?.until ?? null, spot: await spotName(r.offer?.spot ?? null), cutoffAt: r.until, uses: r.uses?.name ?? null, way: way === "membership" || way === "pack" ? way : null, freeUntil: null };
      }));
    },
    mayBook: async (sessionId, forId): Promise<BookAnswer> => {
      need("book");
      const session = await classOf(sessionId);
      const s = await sheet(sessionId, forId);
      if (s.refusal !== null) await classesOf(s.refusal);
      return answerOf(s, await around(session, forId, s.newcomer === true), forId, await dropInIdOf(session));
    },
    sign: async (version, name, forId) => {
      const { rule } = await rulesFor(forId);
      if (rule === undefined || num(rule["version"]) !== version) throw new Refused({ why: "ask" });
      try {
        const { data } = await raw.send<{ data: Row }>("POST", `/public/records/${await ref("rule_signatures", "create")}`, { body: { values: { rules_id: rule["id"], typed_name: name.trim() } }, forId });
        // Somebody new has told nobody their name until they sign.
        if (forId === null) {
          const [mine] = await all("people");
          if (mine !== undefined && (str(mine["name"]) ?? "") === "") await client.update(await ref("people", "update"), String(mine["id"]), { name: name.trim() }).catch(() => undefined);
        }
        return str(data["signed_at"]) ?? new Date(now()).toISOString();
      } catch (error) {
        const { signedAt } = await rulesFor(forId);
        // Signed a moment ago from another page: once is enough.
        if (signedAt !== null) return signedAt;
        throw error;
      }
    },
    book: async (input) => {
      need("book");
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
    // The same press twice is one place on the list: Adminium keeps one a person and class.
    joinList: async (sessionId, forId) => {
      need("list");
      try {
        await client.book.wait(await ref("bookings"), sessionId, forId === null ? {} : { for: forId });
      } catch (error) {
        return refused(error instanceof PublicApiError ? new DoorError(error.status, error.code, error.message, error.params) : error, sessionId, forId);
      }
      const place = (await port.waiting()).find((w) => w.sessionId === sessionId && w.forId === forId);
      if (place === undefined) throw new Refused({ why: "over" });
      return place;
    },
    leaveList: async (place) => {
      need("list");
      await client.book.leave(await ref("bookings"), place.sessionId, place.forId === null ? {} : { for: place.forId });
    },
    mayCancel: async (booking) => {
      need("book");
      const [now_, rows] = await Promise.all([sheet(booking.sessionId, booking.forId), booking.forId === null ? all("bookings") : ofChild("bookings", booking.forId)]);
      const answer = cancelOf(now_, num(rows.find((r) => String(r["id"]) === booking.id)?.["late_fee"]));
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
    saveBorn: async (born, forId) => void (await client.family.giveBirthDate(born, forId === null ? {} : { for: forId }).catch(said)),
    offer: async (sessionId) => {
      need("list");
      const { forId, me: place, sheet: s } = await offered(sessionId);
      if (place === null || s.booking !== null) return null;
      const answer = answerOf(s, await around(await classOf(sessionId), forId), forId, await dropInIdOf(await classOf(sessionId)));
      const state = place.offer !== null ? "open" : place.ended;
      if (state === null) return null;
      return { sessionId, state, offeredAt: place.offer?.at ?? null, until: place.offer?.until ?? null, spot: await spotName(place.offer?.spot ?? null), holding: answer.holdings[0] ?? null, dropIn: answer.buy.dropIn, cancel: answer.cancel };
    },
    takeOffer: async (sessionId) => {
      const { forId, me: place } = await offered(sessionId);
      const offer = await port.offer(sessionId);
      if (offer === null || place?.offer == null || offer.state === "late") return { kind: "late" };
      const way = offer.holding !== null ? { holding: offer.holding.key } : offer.dropIn !== null ? { dropIn: offer.dropIn.id } : null;
      if (way === null || offer.state === "taken") return { kind: "taken" };
      try {
        const done = await port.book({ sessionId, forId, with: way, spotId: place.offer.spot, price: offer.holding === null ? (offer.dropIn?.price ?? null) : null, key: `take-offer-${sessionId}-${String(Date.parse(place.offer.until))}` });
        return done.kind === "pay" ? done : { ...done, paid: null };
      } catch (error) {
        if (error instanceof Refused && error.refusal.why === "full") return { kind: "taken" };
        throw error;
      }
    },
    passOffer: async (sessionId) => {
      need("list");
      const { forId } = await offered(sessionId);
      await client.book.leave(await ref("bookings"), sessionId, forId === null ? {} : { for: forId });
    },
    pass: async (forId) => {
      const mine = (await bookingsOf(forId === null ? await all("bookings") : await ofChild("bookings", forId), forId)).filter((b) => b.state === "booked" && Date.parse(b.endsAt) > now()).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
      const of = async (b: Booking | undefined): Promise<Pass | null> => {
        if (b === undefined) return null;
        const p = await client.passes.of(b.id, forId === null ? {} : { for: forId });
        return { bookingId: b.id, forId, title: b.title, startsAt: b.startsAt, endsAt: b.endsAt, roomId: b.roomId, locationId: b.locationId, spot: b.spot, validFrom: p.from ?? b.startsAt, validTo: p.until ?? b.endsAt, code: p.from !== null && Date.parse(p.from) > now() ? null : p.code };
      };
      const isToday = (b: Booking) => dayIn(b.startsAt, clock.zone) === today();
      const [first, next] = await Promise.all([of(mine.find(isToday)), of(mine.find((b) => !isToday(b)))]);
      return { today: first, next };
    },
    feed: async () => feedLink(await raw.send("GET", "/public/calendar-feed")),
    resetFeed: async () => feedLink(await raw.send("POST", "/public/calendar-feed/renew", { body: {} })),

    wallet: async (): Promise<Wallet> => {
      const [memberships, { packs, receipts }, fees, owed, withdrawals, online] = await Promise.all([membershipViews(), bought(), all("fees"), all("owed"), all("withdrawals").catch(() => [] as Row[]), payOnline()]);
      return {
        memberships, packs, payOnline: online, receipts: receipts.sort((a, b) => b.paidAt.localeCompare(a.paidAt)),
        fees: fees.filter((f) => (f["state"] === "unpaid" || f["state"] === "waiting") && num(f["still_charged"]) !== 0).map((f): FeeView => ({ id: String(f["id"]), title: str(f["title"]) ?? "", classAt: String(f["class_at"]), amount: num(f["due"]) ?? num(f["amount"]) ?? 0, state: f["state"] === "unpaid" ? "unpaid" : "waiting", sentAt: str(f["asked_at"]), waiveUntil: str(f["waive_until"]) })),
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
      const asked = await Promise.all(periods.map((n) => client.memberships.previewPause(membershipId, n).catch(said)));
      const first = asked[0]!;
      const day = (at: string | null) => (at === null ? null : dayIn(at, clock.zone));
      return {
        membershipId, perYear: policy.perYear, left: first.left, startsOn: day(first.from)!, fee: first.fee === null ? null : Number(first.fee), noticeDays: policy.noticeDays, movesTerm: first.movesTerm,
        // It is paid again on `until`: the last day of the pause is the one before.
        lengths: asked.map((a) => ({ periods: a.periods, until: addDays(day(a.until)!, -1), minimumEnds: day(a.termEndsAfter) })),
      };
    },
    pause: async (membershipId, periods) => {
      need("pause");
      const terms = await client.memberships.previewPause(membershipId, periods).catch(said);
      return client.memberships.pause(membershipId, terms).catch(said);
    },
    payDue: (membershipId) => client.memberships.pay(membershipId).catch(said),
    payPause: (membershipId) => client.memberships.payPause(membershipId).catch(said),
    resume: (membershipId) => client.memberships.resume(membershipId).catch(said),
    // Silence keeps the old price: only a yes is sent.
    answerPrice: async (membershipId, accept) => {
      if (accept) await client.memberships.acceptPrice(membershipId);
    },
    manage: (membershipId) => client.memberships.manage(membershipId),
    keep: (membershipId) => client.memberships.undoCancel(membershipId),
    pay: async (what) => {
      const started = await client.payments.start(await ref("fee" in what ? "fees" : "owed"), "fee" in what ? what.fee : what.owed).catch((error: unknown) => {
        // Switched off since the page was read: trying again changes nothing.
        if (reasonOf(error) === "off") throw new Refused({ why: "ask" }, error);
        throw error;
      });
      return { url: started.payUrl };
    },
    receipt: async () => {
      throw new Error("no document");
    },
    joinTerms: async (input): Promise<JoinTerms | null> => {
      const prices = await port.prices();
      const link = "link" in input.what ? input.what.link : null;
      let prepared: { at: string } | null = null;
      let forId = input.forId;
      let packId = "pack" in input.what ? input.what.pack : null;
      if (link !== null) {
        const [orders, lines] = await Promise.all([all("orders"), all("order_lines")]);
        const order = orders.find((o) => String(o["id"]) === link && o["state"] === "open" && o["channel"] === "link");
        const line = lines.find((l) => idOf(l["order_id"]) === link && l["kind"] === "pack");
        if (order === undefined || line === undefined) return null;
        prepared = { at: String(order["created_at"]) };
        packId = idOf(line["pack_product_id"]);
        forId = (await following()).find((l) => l.person.key === idOf(line["for_person_id"]))?.person.key ?? null;
      }
      const plan = "plan" in input.what ? prices.plans.find((p) => p.id === (input.what as { plan: string }).plan) : undefined;
      const pack = packId === null ? undefined : prices.packs.find((p) => p.id === packId);
      const thing = plan ?? pack;
      if (thing === undefined || (plan?.guardiansOnly === true && forId === null)) return null;
      const known = pack?.intro === true && prepared === null && (forId !== null || (await client.book.me(await ref("bookings"))).newcomer !== true);
      const [{ rule, signedAt }, { age }, studio, health, ways] = await Promise.all([rulesFor(forId), client.family.age(), port.studio(), plan === undefined ? null : port.health(forId), plan === undefined ? null : client.memberships.available().then((a) => a.ways)]);
      const dates = (startsOn: string): JoinDates => ({
        startsOn, minimumEnds: plan === undefined || plan.minimum === null ? null : termEnd(plan, startsOn), firstCharge: { amount: thing.price + (plan?.joiningFee ?? 0), on: plan === undefined ? today() : startsOn },
        remindBy: plan === undefined ? null : addDays(addMonths(startsOn, 6), -7), coolingOffUntil: addDays(today(), WITHDRAW_DAYS),
      });
      const open = plan === undefined ? prices.payOnline && !known : ways!.provider || ways!.link;
      return {
        kind: plan === undefined ? "pack" : "plan", id: thing.id, forId, price: thing.price, services: open ? [{ service: null, noticeDays: null, pause: plan?.pause != null }] : [],
        newOnly: known, asksEarly: studio.profile !== "us", askBorn: age === "unknown", minor: age === "minor", early: dates(today()), later: dates(addDays(today(), START_DAYS)),
        rules: rule === undefined || signedAt !== null ? null : { version: num(rule["version"]) ?? 1, body: str(rule["body"]) ?? "", publishedAt: str(rule["published_at"]) ?? "" }, signed: signedAt,
        health: health !== null && health.form !== null && health.stop === null, prepared,
      };
    },
    join: async (input, consent) => {
      const terms = await port.joinTerms(input);
      if (terms === null || terms.askBorn || terms.minor) throw new Refused(terms?.askBorn === true ? { why: "born" } : { why: "ask" });
      const { what } = input;
      if (terms.rules !== null) {
        if (consent.signature === null) throw new Refused({ why: "ask" });
        await port.sign(terms.rules.version, consent.signature, terms.forId);
      }
      if ("link" in what) {
        const version = await legalVersion();
        await client.update(await ref("orders", "update"), what.link, { early_use: consent.early, knows_used_up: consent.early, ...(version === null ? {} : { legal_version: version }) }).catch(said);
        return payFor(what.link);
      }
      if ("pack" in what) return buyPack(what.pack, terms.forId, consent.early);
      const [version, { ways }] = await Promise.all([legalVersion(), client.memberships.available()]);
      const made = await client.memberships.start({ plan: what.plan, way: ways.provider ? "provider" : "link", ...(terms.forId === null ? {} : { for: terms.forId }), legal: { version: version ?? NO_TEXTS, earlyStart: consent.early } }).catch(said);
      if (made.url !== null) return { kind: "pay", url: made.url };
      return { kind: "done", startsOn: made.startsAt == null ? today() : dayIn(made.startsAt, clock.zone) };
    },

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
        await client.memberships.withdraw(what.id).catch(notWithdrawn);
        return { receivedAt: new Date(now()).toISOString(), what: what.name, used: null, of: null, paid: null, refund: null, sentTo: email };
      }
      const { withdrawal, refund } = await client.payments.withdraw(await ref("orders"), what.id, { legal: { name, email, language } }).catch(notWithdrawn);
      // The door answers with the sums; how many classes were used is on their own row of it.
      const own = (await listed("withdrawals").catch(() => [] as Row[])).find((w) => String(w["id"]) === String(withdrawal["id"]));
      return { receivedAt: str(withdrawal["received_at"]) ?? new Date(now()).toISOString(), what: what.name, used: num(own?.["classes_used"]), of: num(own?.["classes_sold"]), paid: what.price, refund: refund === null ? null : Number(refund), sentTo: str(withdrawal["email"]) ?? email };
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
    proof: async (request): Promise<ProofPage | null> => {
      // Their own, or one of somebody they pay for.
      const lists = Object.keys(await (refs ??= client.config().then((c) => c.refs))).filter((name) => /(^|_)serious_requests_verified(_\d+)?$/.test(name));
      const row = (await Promise.all(lists.map((name) => all("serious_requests", undefined, name)))).flat().find((r) => String(r["id"]) === request);
      if (row === undefined) return null;
      const state = await client.proofs.state("serious_requests", request);
      const until = state.until ?? new Date(Date.parse(String(row["created_at"])) + 30 * 86_400_000).toISOString();
      return {
        plan: String(row["plan_name"] ?? ""), request, receivedAt: String(row["created_at"]), until,
        state: row["state"] === "decided" ? "decided" : !state.open ? "expired" : state.given ? "sent" : "open",
        file: state.given ? { name: null, at: null } : null,
      };
    },
    sendProof: async (request, file) => {
      try {
        await client.proofs.give("serious_requests", request, file);
      } catch (error) {
        if (error instanceof PublicApiError && error.code === "PUBLIC_UPLOAD_REFUSED") throw new Refused({ why: "over" });
        throw error;
      }
      const page = await port.proof(request);
      if (page === null) throw new Refused({ why: "over" });
      return { ...page, file: { name: file.name, at: new Date(now()).toISOString() } };
    },

    account: async () => {
      const [rules, signatures] = await Promise.all([all("house_rules"), all("rule_signatures")]);
      const rule = rules[0];
      const version = num(rule?.["version"]);
      const mine = signatures.find((s) => num(s["version"]) === version);
      return { rules: rule === undefined || version === null ? null : { version, from: str(rule["published_at"]) ?? "", signedAt: str(mine?.["signed_at"]), body: str(rule["body"]) ?? "" }, health: await port.health(null), keptSignedIn: (await client.devices().catch(() => [])).some((d) => d.current) };
    },
    saveDetails: async (details) => {
      const mine = await me();
      if (mine === null) throw new SignInError("other");
      await client.update(await ref("people", "update"), mine.id, { name: details.name.trim(), phone: details.phone, home_location_id: details.homeLocationId });
    },
    keepHome: async (locationId) => {
      const mine = await me();
      if (mine !== null && mine.homeLocationId === null) await client.update(await ref("people", "update"), mine.id, { home_location_id: locationId });
    },
    saveMessages: async (m) => {
      const mine = await me();
      if (mine !== null) await client.update(await ref("people", "update"), mine.id, { reminders: m.reminders, texts_ok: m.texts, phone: m.phone });
    },
    saveLanguage: async (language) => {
      const mine = await me();
      if (mine !== null) await client.update(await ref("people", "update"), mine.id, { language });
    },
    health: async (forId): Promise<HealthView | null> => {
      try {
        return healthOf(await client.health.mine(forId === null ? {} : { for: forId }), clock.zone);
      } catch (error) {
        // The studio asks none, or the young person decides this alone now.
        if (error instanceof PublicApiError && (error.status === 404 || error.code === "PUBLIC_HEALTH_REFUSED")) return null;
        throw error;
      }
    },
    saveHealth: async (values, version, language, forId) => (await client.health.answer({ ...(forId === null ? {} : { for: forId }), values, version, language, consent: true }).catch(said)).state,
    agreeHealth: async (what, version, seen, forId) => {
      const input = { ...(forId === null ? {} : { for: forId }), version, seen, consent: true };
      await (what === "agree" ? client.health.agree(input) : client.health.confirm(input)).catch((error: unknown) => {
        if (reasonOf(error) === "changed") throw new Changed();
        return said(error);
      });
    },
    dropHealth: async (forId) => void (await client.health.withdraw(forId === null ? {} : { for: forId }).catch(said)),
    download: async () => {
      const file = await client.downloadMyData().catch(fresh);
      return { blob: file.blob, filename: file.filename ?? "my-data.zip" };
    },
    erase: async () => {
      // Asked anew, never as it was read before: whoever still pays keeps their account, and nothing is sent.
      const plans = new Map<string, Plan>();
      const held = await client.memberships.mine().then(async ({ memberships }) => {
        if (memberships.some((m) => m.status === "cancelling" || m.status === "trialing")) for (const plan of (await port.prices()).plans) plans.set(plan.id, plan);
        return memberships;
      }).catch((error: unknown) => { throw new PayingUnread("memberships", { cause: error }); });
      const day = (at: string) => dayIn(at, clock.zone);
      const paying = stillPaying(held, { plan: (id) => plans.get(id), termEnd, day, today: today() });
      if (paying !== null) throw new StillPaying(paying);
      const { keptBalances } = await client.forgetMe().catch((error: unknown) => {
        const refused = payingRefused(error, day);
        if (refused !== null) throw new StillPaying(refused, error);
        return fresh(error);
      });
      return { kept: keptBalances };
    },
    addChild: async (name, born) => void (await client.family.addChild({ name: name.trim(), born }).catch(said)),
    inviteTeen: async (childId, email) => void (await client.family.inviteLogin(childId, email.trim()).catch(said)),
    takeBackLogin: async (childId) => void (await client.family.takeBackLogin(childId).catch(said)),
    inviteGuardian: async (childId, email) => void (await client.family.invite({ as: "guardian", for: childId, email: email.trim() }).catch(said)),
    answerLink: async (ask, agreed) => void (await (agreed ? client.family.accept(ask.id) : client.family.end(ask.id)).catch(said)),
    confirmChild: async (linkId) => void (await client.family.prove(linkId).catch(said)),
  };
  // Whatever changes something: what was read before it is asked again.
  for (const [name, run] of Object.entries(port) as [string, unknown][]) {
    if (typeof run !== "function" || READS.has(name)) continue;
    (port as unknown as Record<string, unknown>)[name] = async (...args: unknown[]) => {
      try {
        return (await (run as (...a: unknown[]) => unknown).apply(port, args)) as unknown;
      } finally {
        forgetAll();
      }
    };
  }
  return port;
}

/** The last day of a plan's minimum term that starts on `from`. */
export function termEnd(plan: Pick<Plan, "minimum" | "every" | "period">, from: string): string {
  const n = (plan.minimum ?? 0) * plan.every;
  const next = plan.period === "month" ? addMonths(from, n) : plan.period === "year" ? addMonths(from, 12 * n) : addDays(from, plan.period === "week" ? 7 * n : n);
  return addDays(next, -1);
}
/** The address of one's own calendar; an Adminium that has no address of its own on the web can make none. */
function feedLink(reply: { data: { link: string | null } }): string {
  if (reply.data.link === null) throw new Refused({ why: "ask" });
  return reply.data.link;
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
