/**
 * The sample studio as the member side meets it: Hafenlicht Studio on Thursday 15 October 2026 at 15:40, in memory.
 *
 * It stands in for Adminium, so it answers what Adminium answers (may this person book, with what, what does a cancel
 * cost) and keeps what is done for as long as the page is open. Only the sample build carries it: a live install reads
 * Adminium and never this file. Nothing is paid, sent or stored here.
 */
import { addDays, dayIn, instantIn } from "../i18n/format.ts";
import { DOOR_IDS, type DoorId } from "./doors.ts";
import {
  firstOf, Late, Refused, TooMany, SignInError, WaitingDoor,
  type AccountView, type BookAnswer, type BookDone, type BookInput, type Booking, type CancelAnswer, type CancelForm, type CancelReceipt, type Child,
  type HealthQuestion, type HealthValues, type HealthView, type Holding, type House, type JoinConsent, type JoinDates, type JoinDone, type JoinInput, type JoinTerms, type LateCost, type LegalShelf, type Me, type MemberPort, type Messages,
  type MembershipAction, type MembershipView, type Moment, type Notice, type NoticeReceipt, type Offer, type OfferDone, type PackProduct, type PackView, type Pass, type PassAnswer, type PauseAnswer, type Plan, type PriceList, type ProofPage,
  type Refusal, type RulesText, type Service, type Session, type Spot, type Studio, type Waiting, type Wallet, type Withdrawable, type WithdrawReceipt,
} from "./port.ts";
import { StillPaying } from "./paying.ts";
import { dropInsOf, houseOf, packsOf, placesLeft, plansOf, sessionOf, spotKindOf, studioOf, type Row } from "./rows.ts";
import { addMonths } from "../lib/months.ts";
import { linesOf } from "./health.ts";
import { EXTRA } from "./sample-extra.ts";
import { SAMPLE_LEGAL } from "./sample-legal.ts";
import { wireRows } from "./sample-rows.ts";
import { SAMPLE_MOMENT, SAMPLE_ZONE } from "./sample.ts";
import studio from "./studio.json" with { type: "json" };

const at = (moment: string): Moment => instantIn(moment.slice(0, 10), moment.slice(11, 16), SAMPLE_ZONE);
const euros = (cents: number): number => cents / 100;
const after = (moment: Moment, minutes: number): Moment => new Date(Date.parse(moment) + minutes * 60_000).toISOString();
export function ageOn(born: string, day: string): number {
  const years = Number(day.slice(0, 4)) - Number(born.slice(0, 4));
  return day.slice(5) < born.slice(5) ? years - 1 : years;
}
/** "t…@example.com": an address shown to whoever may not own it. */
export const masked = (email: string): string => email.replace(/^(.)[^@]*/, "$1…");

interface Person { id: string; name: string; email: string | null; phone: string | null; born: string | null; home: string | null; language: string }
interface HeldMembership { id: string; plan: string; member: string; payer: string; state: string; start: string; madeAt: Moment; early: boolean; service: Service; location: string; price: number; paidThrough: string | null; endsOn: string | null; cancelledAt: Moment | null; pause: { from: string; until: string; fee: number | null; paidAt: Moment | null } | null; pausesUsed: number; offer: { to: number; on: string; askedAt: Moment } | null }
interface HeldPack { id: string; product: string; holder: string; for: string; usedEarlier: number; boughtAt: Moment; online: boolean; usableFrom: string | null; endedAt: Moment | null; service: Service | null }
interface Made { id: string; session: string; person: string; way: "membership" | "pack" | "single" | "free"; with: string | null; by: string; spot: string | null; state: Booking["state"]; desk: boolean; promoted: boolean; refilled: boolean }
interface Waits { id: string; session: string; person: string; joinedAt: Moment; state: "waiting" | "offered" | "booked" | "left" | "closed"; offeredAt: Moment | null; offerUntil: Moment | null; spot: string | null }

const TAKES = new Set<Booking["state"]>(["held", "booked", "attended", "no_show"]);
const SERVICES: Record<string, Service> = { Stripe: "stripe", PayPal: "paypal", GoCardless: "gocardless" };

/** How a test or a preview opens the sample: as whom, at which moment, and with which doors shut. */
export interface WorldOptions {
  as?: string | null;
  now?: Moment;
  /** Doors to answer as a live install does while they wait. */
  without?: readonly DoorId[];
  /** Every read fails, as when the studio can't be reached. */
  /** No answer at all, or a studio that asks for a pause. */
  offline?: boolean | "busy";
  profile?: Studio["profile"];
  /** One of the built-in looks, as the studio's settings would name it. */
  look?: Studio["look"];
}

export class SampleWorld implements MemberPort {
  readonly source = "sample" as const;
  offline: boolean | "busy";
  private clock: number;
  private who: string | null;
  private readonly without: ReadonlySet<DoorId>;
  private readonly studioRow: Studio;
  private readonly houseFacts: House;
  private readonly planList: Plan[];
  private readonly packList: PackProduct[];
  private readonly dropInList;
  private readonly sessionRows: Map<string, Session>;
  private readonly spotRows: Row[];
  readonly people = new Map<string, Person>();
  private readonly links: { guardian: string; child: string; since: Moment }[];
  private readonly messages = new Map<string, Messages>();
  /** Children the desk added, until their guardian says yes. */
  private readonly asked: { id: string; guardian: string; child: string }[] = [];
  private readonly teens: Record<string, { invitedAt: Moment; since: Moment | null; email: string }> = {};
  readonly signed = new Map<string, Moment>();
  private readonly rulesNow: RulesText;
  readonly made: Made[];
  readonly waits: Waits[];
  readonly memberships: HeldMembership[];
  readonly packs: HeldPack[];
  readonly notices: Notice[] = [];
  private readonly returned: { id: string; person: string; pack: string; receivedAt: Moment; used: number; paid: number; refund: number; refundBy: string; refundedAt: Moment | null }[] = [];
  private readonly fees: { id: string; booking: string; person: string; amount: number; state: "waiting" | "unpaid" | "paid" | "waived"; waiveUntil: Moment; sentAt: Moment | null }[];
  private readonly debts: { id: string; person: string; amount: number; bankCharge: number; period: string; paid: boolean }[];
  readonly requests = Object.fromEntries(Object.entries(EXTRA.requests).map(([k, v]) => [k, { ...v }]));
  private readonly healthSaid = new Map<string, { values: HealthValues; on: string }>();
  private readonly seenAge = new Set<string>();
  /** Whose date of birth nobody knows yet: asked at their first purchase. The sample's own adults gave theirs at the desk. */
  readonly ageless = new Set<string>();
  private kept = true;
  private feedNo = 1;
  private n = 0;

  constructor(options: WorldOptions = {}) {
    this.clock = options.now === undefined ? SAMPLE_MOMENT : Date.parse(options.now);
    this.who = options.as ?? null;
    this.without = new Set(options.without ?? []);
    this.offline = options.offline ?? false;
    const rows = wireRows();
    const all = (ref: string) => rows.get(ref) ?? [];
    this.studioRow = { ...studioOf(all("settings")[0]!, SAMPLE_ZONE, "EUR"), ...(options.profile === undefined ? {} : { profile: options.profile }), ...(options.look === undefined ? {} : { look: options.look }) };
    this.houseFacts = houseOf({ locations: all("locations"), rooms: all("rooms"), spots: all("spots"), class_types: all("class_types"), drop_ins: all("drop_ins"), instructors: all("instructors"), closures: all("closures") });
    this.planList = plansOf({ membership_plans: all("membership_plans"), plan_class_types: all("plan_class_types"), plan_locations: all("plan_locations") });
    this.packList = packsOf({ pack_products: all("pack_products"), class_groups: all("class_groups"), class_types: all("class_types") });
    this.dropInList = dropInsOf(all("drop_ins"));
    this.sessionRows = new Map(all("sessions").map((r) => [String(r["id"]), sessionOf(r)]));
    this.spotRows = all("spots");
    const rules = all("house_rules").find((r) => r["state"] === "current")!;
    this.rulesNow = { version: Number(rules["version"]), body: String(rules["body"]), publishedAt: String(rules["published_at"]) };
    for (const r of all("people")) this.people.set(String(r["id"]), { id: String(r["id"]), name: String(r["name"]), email: (r["email"] as string | undefined) ?? null, phone: null, born: (r["born_on"] as string | undefined) ?? null, home: String(r["home_location_id"]), language: "en-US" });
    this.links = all("guardian_links").map((r) => ({ guardian: String(r["guardian_id"]), child: String(r["child_id"]), since: String(r["created_at"]) }));
    for (const [id, t] of Object.entries(EXTRA.teenLogins)) this.teens[id] = { invitedAt: at(t.invitedAt), since: at(t.since), email: this.people.get(id)!.email! };
    for (const r of all("rule_signatures")) if (String(r["rules_id"]) === String(this.rulesNow.version)) this.signed.set(String(r["person_id"]), String(r["signed_at"]));

    this.made = (studio.bookings as unknown as Record<string, string | boolean | undefined>[]).map((b) => ({
      id: b["id"] as string, session: b["session"] as string, person: b["person"] as string, way: b["way"] === "membership" || b["way"] === "pack" ? b["way"] : ("single" as const), with: (b["holdingRef"] as string | undefined) ?? null,
      by: b["holder"] as string, spot: (b["spot"] as string | undefined) ?? null, state: b["byStudio"] === true ? "class_cancelled" : (b["state"] as Booking["state"]), desk: b["channel"] === "desk", promoted: b["promoted"] === true, refilled: b["refilled"] === true,
    }));
    this.waits = (studio.waitingList as unknown as Record<string, string | undefined>[]).map((w, i) => ({
      id: `w${String(i + 1)}`, session: w["session"]!, person: w["person"]!, joinedAt: at(w["joinedAt"]!), state: (w["state"] === "lapsed" ? "closed" : w["state"]) as Waits["state"],
      offeredAt: w["offeredAt"] === undefined ? null : at(w["offeredAt"]), offerUntil: w["offerUntil"] === undefined ? null : at(w["offerUntil"]), spot: w["state"] === "offered" ? "R8" : null,
    }));
    this.memberships = (studio.memberships as unknown as { id: string; plan: string; member: string; payer: string; state: string; since: string; earlyStart?: boolean; provider: string; location: string; price: number; paidThrough?: string; endsOn?: string; pause?: { from: string; until: string; fee: number; feePaidAt: string; pausesThisYear: number } }[]).map((m) => ({
      id: m.id, plan: m.plan, member: m.member, payer: m.payer, state: m.endsOn !== undefined ? "ending" : m.state, start: EXTRA.starts[m.id] ?? m.since.slice(0, 10), madeAt: at(m.since), early: m.earlyStart ?? false, service: SERVICES[m.provider] ?? "stripe",
      location: m.location, price: euros(m.price), paidThrough: m.paidThrough ?? null, endsOn: m.endsOn ?? null, cancelledAt: EXTRA.cancelledAt[m.id] === undefined ? null : at(EXTRA.cancelledAt[m.id]!),
      pause: m.pause === undefined ? null : { from: m.pause.from, until: m.pause.until, fee: euros(m.pause.fee), paidAt: at(m.pause.feePaidAt) }, pausesUsed: m.pause?.pausesThisYear ?? 0,
      offer: EXTRA.priceOffers[m.id] === undefined ? null : { to: euros(EXTRA.priceOffers[m.id]!.to), on: EXTRA.priceOffers[m.id]!.on, askedAt: at(EXTRA.priceOffers[m.id]!.askedAt) },
    }));
    const sold = new Map((studio.money as unknown as { id: string; provider?: string }[]).map((m) => [m.id, m.provider]));
    this.packs = (studio.vouchers as unknown as { id: string; product: string; holder: string; earmarkedFor?: string; bought: string; usedEarlier: number; channel: string; state: string; sale?: string }[]).map((v) => ({
      id: v.id, product: v.product, holder: v.holder, for: v.earmarkedFor ?? v.holder, usedEarlier: v.usedEarlier, boughtAt: at(v.bought), online: v.channel === "online", usableFrom: null, endedAt: null, service: SERVICES[sold.get(v.sale ?? "") ?? ""] ?? null,
    }));
    for (const w of studio.withdrawals) {
      const pack = this.packs.find((p) => p.id === w.what)!;
      pack.endedAt = at(w.received);
      this.returned.push({ id: `wd-${w.what}`, person: w.person, pack: w.what, receivedAt: at(w.received), used: w.classesUsed, paid: euros(w.refund / (1 - w.classesUsed / w.of)), refund: euros(w.refund), refundBy: w.refundBy, refundedAt: at(w.refundedAt) });
    }
    this.fees = (studio.fees as unknown as { id: string; booking: string; person: string; amount: number; state: string; waiveUntil: string; sentAt?: string }[]).map((f) => ({ id: f.id, booking: f.booking, person: f.person, amount: euros(f.amount), state: f.state === "in_waive_window" ? "waiting" : (f.state as "unpaid"), waiveUntil: at(f.waiveUntil), sentAt: f.sentAt === undefined ? null : at(f.sentAt) }));
    this.debts = studio.owed.map((o, i) => ({ id: `owed-${String(i + 1)}`, person: o.person, amount: euros(o.amount), bankCharge: euros(o.bankCharge), period: o.period, paid: false }));
    this.recount();
  }

  // ── the sample's own handles ──
  /** Move the clock (a preview of the pass, a test of a cut-off). */
  setNow(moment: Moment): void {
    this.clock = Date.parse(moment);
  }
  signInAs(id: string | null): void {
    this.who = id;
  }
  /** The classes as the desk left them: taught, called off, moved. */
  takeSessions(rows: readonly Row[]): void {
    for (const r of rows) this.sessionRows.set(String(r["id"]), sessionOf(r));
    this.recount();
  }
  has(door: DoorId): boolean {
    return DOOR_IDS.includes(door) && !this.without.has(door);
  }
  now(): number {
    return this.clock;
  }
  private need(door: DoorId): void {
    if (!this.has(door)) throw new WaitingDoor(door);
  }

  private get today(): string {
    return dayIn(new Date(this.clock).toISOString(), SAMPLE_ZONE);
  }
  private get moment(): Moment {
    return new Date(this.clock).toISOString();
  }
  private past(moment: Moment): boolean {
    return Date.parse(moment) <= this.clock;
  }
  private reach(): void {
    if (this.offline === "busy") throw new TooMany();
    if (this.offline) throw new Error("offline");
  }
  private get self(): string {
    this.reach();
    if (this.who === null) throw new SignInError("other");
    return this.who;
  }
  private name(id: string): string {
    return this.people.get(id)?.name ?? "";
  }
  private session(id: string): Session {
    const s = this.sessionRows.get(id);
    if (s === undefined) throw new Refused({ why: "over" });
    return s;
  }
  private childrenOf(guardian: string): string[] {
    return this.links.filter((l) => l.guardian === guardian).map((l) => l.child);
  }
  private guardianOf(child: string): string | null {
    return this.links.find((l) => l.child === child)?.guardian ?? null;
  }
  /** The person a request is for: oneself, or a child of one's own. Anybody else is refused. */
  private forWhom(forId: string | null): string {
    const me = this.self;
    if (forId === null || forId === me) return me;
    if (!this.childrenOf(me).includes(forId)) throw new Refused({ why: "ask" });
    return forId;
  }
  private forIdOf(person: string): string | null {
    return person === this.who ? null : person;
  }
  private plan(id: string): Plan {
    return this.planList.find((p) => p.id === id)!;
  }
  private product(id: string): PackProduct {
    return this.packList.find((p) => p.id === id)!;
  }
  private next(kind: string): string {
    this.n += 1;
    return `${kind}-${String(this.n)}`;
  }

  // ── places ──
  private taking(session: string): Made[] {
    return this.made.filter((b) => b.session === session && TAKES.has(b.state));
  }
  private onList(session: string): Waits[] {
    return this.waits.filter((w) => w.session === session && (w.state === "waiting" || w.state === "offered")).sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));
  }
  /** Each class's places left and people waiting, counted again after a change. An open offer holds its place. */
  recount(only?: string): void {
    const online = new Map((studio.sessions as { id: string; onlineCap: number }[]).map((s) => [s.id, s.onlineCap]));
    for (const [id, s] of this.sessionRows) {
      if (only !== undefined && id !== only) continue;
      const offered = this.onList(id).filter((w) => w.state === "offered").length;
      const taking = this.taking(id);
      this.sessionRows.set(id, { ...s, waiting: this.onList(id).length, free: placesLeft({ places: s.places, online: online.get(id) ?? s.places, booked: taking.length, bookedOnline: taking.filter((b) => !b.desk).length, offered }) });
    }
  }

  // ── what a person holds ──
  private covers(plan: Plan | PackProduct, session: Session): boolean {
    const type = this.houseFacts.types.find((t) => t.id === session.typeId);
    if (type === undefined) return false;
    if (plan.locations !== null && !plan.locations.includes(session.locationId)) return false;
    if ("classes" in plan) return type.kind === "class" && (plan.covers === null || type.dropIn?.name.startsWith(plan.covers) === true);
    return plan.covers === null ? type.kind === "class" : plan.covers.includes(type.id);
  }
  private spends(b: Made): boolean {
    return TAKES.has(b.state) || (b.state === "late_cancelled" && !b.refilled);
  }
  private used(pack: HeldPack): number {
    return pack.usedEarlier + this.made.filter((b) => b.with === pack.id && this.spends(b)).length;
  }
  private packUntil(pack: HeldPack): string | null {
    const days = this.made.filter((b) => b.with === pack.id && this.spends(b)).map((b) => dayIn(this.session(b.session).startsAt, SAMPLE_ZONE)).sort();
    if (days[0] === undefined) return null;
    return addDays(addMonths(days[0], Math.round(this.product(pack.product).validDays / 30.4)), -1);
  }
  /** A membership's months run from its own start day, never from the first of the calendar's. */
  private monthOf(m: HeldMembership, day: string): { from: string; to: string } {
    let n = 0;
    while (addMonths(m.start, n + 1) <= day) n += 1;
    return { from: addMonths(m.start, n), to: addMonths(m.start, n + 1) };
  }
  private monthUse(m: HeldMembership, day: string): number {
    const { from, to } = this.monthOf(m, day);
    return this.made.filter((b) => b.with === m.id && this.spends(b)).filter((b) => { const d = dayIn(this.session(b.session).startsAt, SAMPLE_ZONE); return d >= from && d < to; }).length;
  }
  private weekUse(m: HeldMembership, day: string): number {
    const back = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
    const from = addDays(day, -back);
    const to = addDays(from, 7);
    return this.made.filter((b) => b.with === m.id && this.spends(b)).filter((b) => { const d = dayIn(this.session(b.session).startsAt, SAMPLE_ZONE); return d >= from && d < to; }).length;
  }
  private late(way: "membership" | "pack" | "single"): LateCost {
    if (way === "pack") return { kind: "credit" };
    if (way === "single") return { kind: "price" };
    return this.studioRow.fee === null ? { kind: "nothing" } : { kind: "fee", amount: this.studioRow.fee };
  }
  private live(m: HeldMembership, day: string): boolean {
    if (day < m.start || m.state === "past_due" || m.state === "ended") return false;
    if (m.endsOn !== null && day > m.endsOn) return false;
    return m.pause === null || day < m.pause.from || day > m.pause.until;
  }
  private holdings(person: string, session: Session): { holdings: Holding[]; spent: { of: number; again: string } | null } {
    const day = dayIn(session.startsAt, SAMPLE_ZONE);
    let spent: { of: number; again: string } | null = null;
    const plans = this.memberships.filter((m) => m.member === person && this.live(m, day) && this.covers(this.plan(m.plan), session)).flatMap((m): Holding[] => {
      const plan = this.plan(m.plan);
      const count = plan.perMonth === null ? this.weekUse(m, day) : this.monthUse(m, day);
      if (plan.perMonth !== null && count >= plan.perMonth) {
        spent = { of: plan.perMonth, again: this.monthOf(m, day).to };
        return [];
      }
      return [{ key: m.id, way: "membership", name: plan.name, left: null, until: m.endsOn, used: plan.perMonth === null ? { count, of: null, per: "week" } : { count, of: plan.perMonth, per: "month" }, late: this.late("membership") }];
    });
    const packs = this.packs
      .filter((p) => p.for === person && p.endedAt === null && this.covers(this.product(p.product), session) && (p.usableFrom === null || day >= p.usableFrom))
      .map((p) => ({ p, left: this.product(p.product).classes - this.used(p), until: this.packUntil(p) }))
      .filter((x) => x.left > 0 && (x.until === null || day <= x.until))
      .sort((a, b) => (a.until ?? "9").localeCompare(b.until ?? "9"))
      .map(({ p, left, until }): Holding => ({ key: p.id, way: "pack", name: this.product(p.product).name, left, until, used: null, late: this.late("pack") }));
    return { holdings: [...plans, ...packs], spent };
  }
  private isMember(person: string): boolean {
    return this.memberships.some((m) => m.member === person && ["active", "scheduled", "paused", "ending"].includes(m.state));
  }
  /** Three marks inside thirty days stop booking for a week (the studio's own numbers). */
  private blockedUntil(person: string): Moment | null {
    const b = (studio.blocks as { person: string; until: string }[]).find((x) => x.person === person);
    const until = b === undefined ? null : instantIn(b.until, "00:00", SAMPLE_ZONE);
    return until !== null && !this.past(until) ? until : null;
  }
  private boughtBefore(person: string): boolean {
    return this.packs.some((p) => p.holder === person) || this.memberships.some((m) => m.payer === person) || this.made.some((b) => b.person === person);
  }
  private spots(session: Session, person: string | null): Spot[] | null {
    const room = this.houseFacts.rooms.find((r) => r.id === session.roomId);
    if (room?.pickSpot !== true) return null;
    const day = dayIn(session.startsAt, SAMPLE_ZONE);
    const taken = new Set([...this.taking(session.id).filter((b) => b.person !== person).map((b) => b.spot), ...this.onList(session.id).map((w) => w.spot)]);
    return this.spotRows
      .filter((r) => r["room_id"] === room.id)
      .map((r) => {
        const off = studio.spotBlocks.find((b) => b.spot === r["name"] && day >= b.from && day < b.until);
        return { id: String(r["name"]), name: String(r["name"]), row: Number(r["row"]), col: Number(r["col"]), kind: spotKindOf(r["kind"]), state: off !== undefined ? ("off" as const) : taken.has(String(r["name"])) ? ("taken" as const) : ("free" as const), backOn: off?.until ?? null };
      });
  }

  private refusal(person: string, session: Session, holdings: Holding[], spent: { of: number; again: string } | null): Refusal | null {
    if (session.state !== "planned" || this.past(session.startsAt)) return { why: "over" };
    const blocked = this.blockedUntil(person);
    if (blocked !== null) return { why: "blocked", until: blocked };
    const debt = this.debts.find((d) => d.person === person && !d.paid);
    if (debt !== undefined) return { why: "owes", amount: debt.amount + debt.bankCharge };
    const opens = this.isMember(person) ? session.membersOpenAt : session.opensAt;
    if (opens !== null && !this.past(opens)) return { why: "not-open", opensAt: session.opensAt!, membersOpenAt: session.membersOpenAt };
    const type = this.houseFacts.types.find((t) => t.id === session.typeId);
    const born = this.people.get(person)?.born ?? null;
    if (type !== undefined && (type.ageFrom !== null || type.ageTo !== null)) {
      if (born === null && this.ageless.has(person)) return { why: "born" };
      const age = born === null ? null : ageOn(born, dayIn(session.startsAt, SAMPLE_ZONE));
      if (age === null || age < (type.ageFrom ?? 0) || age > (type.ageTo ?? 200)) return { why: "age", from: type.ageFrom, to: type.ageTo, age };
    }
    const mine = this.made.filter((b) => b.person === person && TAKES.has(b.state));
    if (mine.some((b) => b.session === session.id)) return { why: "already" };
    for (const b of mine) {
      const s = this.session(b.session);
      if (s.startsAt < session.endsAt && session.startsAt < s.endsAt) return { why: "same-time", title: s.title, startsAt: s.startsAt, endsAt: s.endsAt, room: this.houseFacts.rooms.find((r) => r.id === s.roomId)?.name ?? "" };
    }
    if (session.free <= 0) return { why: "full" };
    if (holdings.length > 0) return null;
    const day = dayIn(session.startsAt, SAMPLE_ZONE);
    const theirs = this.memberships.filter((m) => m.member === person && this.covers(this.plan(m.plan), session));
    const later = theirs.find((m) => m.state === "scheduled" && day < m.start);
    if (later !== undefined) return { why: "scheduled", plan: this.plan(later.plan).name, startsOn: later.start };
    const paused = theirs.find((m) => m.pause !== null && day >= m.pause.from && day <= m.pause.until);
    if (paused !== undefined) return { why: "paused", plan: this.plan(paused.plan).name, until: paused.pause!.until };
    if (spent !== null) return { why: "limit", per: "month", of: spent.of, again: spent.again };
    return null;
  }

  // ── the studio ──
  async studio(): Promise<Studio> {
    this.reach();
    return this.studioRow;
  }
  async house(): Promise<House> {
    this.reach();
    return this.houseFacts;
  }
  async sessions(from: string, to: string): Promise<Session[]> {
    this.reach();
    const kids = this.who !== null && this.childrenOf(this.who).length > 0;
    const shown = new Set(this.houseFacts.types.filter((t) => t.kind === "class" || kids).map((t) => t.id));
    return [...this.sessionRows.values()]
      .filter((s) => { const d = dayIn(s.startsAt, SAMPLE_ZONE); return d >= from && d <= to && shown.has(s.typeId); })
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.roomId.localeCompare(b.roomId));
  }
  async prices(): Promise<PriceList> {
    this.reach();
    return { plans: this.planList, packs: this.packList, dropIns: this.dropInList, services: ["stripe", "paypal", "gocardless"], payOnline: true, giftCardYears: 3 };
  }
  async legal(): Promise<LegalShelf> {
    this.reach();
    return SAMPLE_LEGAL;
  }

  // ── signing in ──
  async me(): Promise<Me | null> {
    this.reach();
    if (this.who === null) return null;
    const p = this.people.get(this.who)!;
    const teen = p.id in this.teens && this.teens[p.id]!.since !== null;
    return {
      id: p.id, name: p.name, email: p.email, phone: p.phone, language: p.language, homeLocationId: p.home, blockedUntil: this.blockedUntil(p.id),
      paidBy: teen ? firstOf(this.name(this.guardianOf(p.id)!)) : null, children: this.childrenOf(p.id).map((c) => this.child(c)), asks: [],
      toConfirm: this.asked.filter((l) => l.guardian === p.id).map((l) => ({ linkId: l.id, name: this.name(l.child), endsAt: null })),
      reminders: this.messages.get(p.id)?.reminders ?? true, texts: this.messages.get(p.id)?.texts ?? false, member: this.isMember(p.id),
    };
  }
  private child(id: string): Child {
    const p = this.people.get(id)!;
    const teen = this.teens[id];
    return {
      id, name: p.name, born: p.born, age: p.born === null ? null : ageOn(p.born, this.today), rulesSignedAt: this.signed.get(id) ?? null,
      login: teen === undefined ? { state: "none" } : teen.since === null ? { state: "invited", to: masked(teen.email), until: new Date(Date.parse(teen.invitedAt) + 7 * 86_400_000).toISOString() } : { state: "own", since: teen.since, to: masked(teen.email), invitedAt: teen.invitedAt },
    };
  }
  async sendCode(): Promise<void> {
    this.reach();
  }
  /** Any six digits sign in; an address the studio doesn't know becomes a new person. `000000` is the wrong code. */
  async checkCode(email: string, code: string, keep: boolean): Promise<{ ok: true } | { ok: false; triesLeft: number }> {
    this.reach();
    const digits = code.replace(/\D/g, "");
    if (digits.length !== 6 || digits === "000000") return { ok: false, triesLeft: 4 };
    const known = [...this.people.values()].find((p) => p.email?.toLowerCase() === email.trim().toLowerCase());
    if (known !== undefined) this.who = known.id;
    else {
      const id = this.next("person");
      const at0 = email.trim().split("@")[0] ?? "";
      this.people.set(id, { id, name: at0, email: email.trim(), phone: null, born: null, home: null, language: "en-US" });
      this.who = id;
      this.seenAge.add(id);
      this.ageless.add(id);
    }
    this.kept = keep;
    return { ok: true };
  }
  async openLink(): Promise<boolean> {
    return false;
  }
  async ageAsked(): Promise<boolean> {
    return this.who !== null && this.seenAge.has(this.who);
  }
  async confirmAge(oldEnough: boolean): Promise<void> {
    if (this.who === null) return;
    this.seenAge.delete(this.who);
    if (oldEnough) return;
    this.people.delete(this.who);
    this.who = null;
  }
  async signOut(): Promise<void> {
    this.who = null;
  }

  // ── booking ──
  private view(b: Made): Booking {
    const s = this.session(b.session);
    const fee = this.fees.find((f) => f.booking === b.id && f.state !== "waived");
    const freeUntil = b.promoted ? after(s.startsAt, -studio.studio.promotedFreeCancelMinutesBefore) : s.cancelUntil;
    const used = b.way === "membership" ? this.memberships.find((m) => m.id === b.with) : undefined;
    const pack = this.packs.find((p) => p.id === b.with);
    return {
      id: b.id, sessionId: b.session, forId: this.forIdOf(b.person), title: s.title, startsAt: s.startsAt, endsAt: s.endsAt, locationId: s.locationId, roomId: s.roomId, way: b.way,
      used: used !== undefined ? this.plan(used.plan).name : pack !== undefined ? this.product(pack.product).name : null, spot: b.spot, state: b.state, cancelUntil: freeUntil, promoted: b.promoted,
      fee: fee === undefined ? null : { amount: fee.amount, state: fee.state as "waiting", after: fee.waiveUntil },
    };
  }
  async bookings(): Promise<Booking[]> {
    const me = this.self;
    const whose = new Set([me, ...this.childrenOf(me)]);
    return this.made.filter((b) => whose.has(b.person)).map((b) => this.view(b)).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }
  private waitView(w: Waits): Waiting {
    const s = this.session(w.session);
    const line = this.onList(w.session);
    const first = this.holdings(w.person, s).holdings[0];
    return {
      id: w.id, sessionId: w.session, forId: this.forIdOf(w.person), position: line.findIndex((x) => x.id === w.id) + 1, of: line.length, state: w.state === "offered" ? "offered" : "waiting", offerUntil: w.offerUntil, spot: w.spot,
      cutoffAt: this.listCutoff(s), uses: first?.name ?? null, way: first?.way ?? null, freeUntil: this.promotedFree(s),
    };
  }
  async waiting(): Promise<Waiting[]> {
    const me = this.self;
    const whose = new Set([me, ...this.childrenOf(me)]);
    return this.waits.filter((w) => whose.has(w.person) && (w.state === "waiting" || w.state === "offered") && !this.past(this.session(w.session).startsAt)).map((w) => this.waitView(w));
  }
  /**
   * The last moment at which a freed place still books somebody: before the list stops, and early enough that whoever
   * is booked can be told in the day and still say no for nothing. A place freed later in the night is anybody's.
   */
  private listCutoff(s: Session): Moment | null {
    if (!s.listOn || s.listCutoffAt === null) return null;
    const free = this.promotedFree(s);
    const late = new Date(Date.parse(free) - studio.studio.claimMinutes * 60_000).toISOString();
    const quiet = this.studioRow.quiet;
    if (quiet === null) return late < s.listCutoffAt ? late : s.listCutoffAt;
    const last = late < s.listCutoffAt ? late : s.listCutoffAt;
    const day = dayIn(last, SAMPLE_ZONE);
    const [morning, evening] = [instantIn(day, quiet.to, SAMPLE_ZONE), instantIn(day, quiet.from, SAMPLE_ZONE)];
    if (last >= morning && last < evening) return last;
    // In the night: told in the morning, and that is too late when the morning is past `late`.
    const told = last < morning ? morning : instantIn(addDays(day, 1), quiet.to, SAMPLE_ZONE);
    if (told <= late) return last;
    return last < morning ? instantIn(addDays(day, -1), quiet.from, SAMPLE_ZONE) : evening;
  }
  /** Until when somebody the list booked may cancel for nothing: never earlier than anybody else. */
  private promotedFree(s: Session): Moment {
    const late = after(s.startsAt, -studio.studio.promotedFreeCancelMinutesBefore);
    return s.cancelUntil !== null && s.cancelUntil > late ? s.cancelUntil : late;
  }
  private answer(person: string, session: Session): BookAnswer {
    const { holdings, spent } = this.holdings(person, session);
    let refusal = this.refusal(person, session, holdings, spent);
    const type = this.houseFacts.types.find((t) => t.id === session.typeId);
    const buys = this.guardianOf(person) === null;
    const dropIn = buys ? (this.dropInList.find((d) => d.name === type?.dropIn?.name) ?? null) : null;
    const intro = buys && !this.boughtBefore(person) && type?.kind === "class" ? (this.packList.find((p) => p.intro) ?? null) : null;
    const cutoff = this.listCutoff(session);
    const listOpen = cutoff !== null && !this.past(cutoff);
    const line = this.onList(session.id);
    // Nothing covers it and nothing is sold to them: only the studio can help.
    if (refusal === null && holdings.length === 0 && dropIn === null && intro === null) refusal = { why: "ask" };
    const bookable = refusal === null || ((refusal.why === "scheduled" || refusal.why === "paused" || refusal.why === "limit") && dropIn !== null);
    return {
      sessionId: session.id, forId: this.forIdOf(person), may: bookable ? "book" : refusal?.why === "full" && listOpen ? "wait" : "no", refusal, holdings,
      spots: this.spots(session, person), cancel: { until: session.cancelUntil, free: session.cancelUntil !== null && !this.past(session.cancelUntil) },
      buy: holdings.length > 0 || this.ageless.has(person) ? { intro: null, dropIn: null } : { intro, dropIn }, askBorn: buys && holdings.length === 0 && this.ageless.has(person), rules: this.signed.has(person) ? null : this.rulesNow,
      list: listOpen ? { waiting: line.length, position: line.length + 1, cutoffAt: cutoff, freeUntil: this.promotedFree(session) } : null,
    };
  }
  async mayBook(sessionId: string, forId: string | null): Promise<BookAnswer> {
    this.need("book");
    return this.answer(this.forWhom(forId), this.session(sessionId));
  }
  async sign(version: number, name: string, forId: string | null): Promise<Moment> {
    this.need("sign");
    const person = this.forWhom(forId);
    if (version !== this.rulesNow.version || name.trim().length < 3) throw new Refused({ why: "ask" });
    this.signed.set(person, this.moment);
    return this.moment;
  }
  async book(input: BookInput): Promise<BookDone> {
    this.need("book");
    const person = this.forWhom(input.forId);
    const session = this.session(input.sessionId);
    const answer = this.answer(person, session);
    if (answer.may !== "book" || answer.rules !== null) throw new Refused(answer.refusal ?? { why: "ask" });
    let way: Made["way"];
    let held: string | null = null;
    if ("holding" in input.with) {
      const key = input.with.holding;
      const h = answer.holdings.find((x) => x.key === key);
      if (h === undefined) throw new Refused({ why: "ask" });
      [way, held] = [h.way, h.key];
    } else {
      if (answer.buy.dropIn?.id !== input.with.dropIn) throw new Refused({ why: "ask" });
      way = "single";
    }
    const free = answer.spots?.filter((s) => s.state === "free") ?? [];
    const spot = answer.spots === null ? null : (free.find((s) => s.id === input.spotId) ?? free[0])?.name ?? null;
    return { kind: "booked", booking: this.view(this.put(session.id, person, way, held, spot, false)) };
  }
  private put(session: string, person: string, way: Made["way"], held: string | null, spot: string | null, promoted: boolean): Made {
    const before = this.made.find((b) => b.session === session && b.person === person);
    const row: Made = before ?? { id: this.next("b"), session, person, way, with: held, by: this.who ?? person, spot, state: "booked", desk: false, promoted, refilled: false };
    Object.assign(row, { way, with: held, spot, state: "booked", promoted });
    if (before === undefined) this.made.push(row);
    this.recount(session);
    return row;
  }
  async joinList(sessionId: string, forId: string | null): Promise<Waiting> {
    this.need("list");
    const person = this.forWhom(forId);
    const session = this.session(sessionId);
    const answer = this.answer(person, session);
    if (answer.may !== "wait") throw new Refused(answer.refusal ?? { why: "over" });
    const row: Waits = { id: this.next("w"), session: sessionId, person, joinedAt: this.moment, state: "waiting", offeredAt: null, offerUntil: null, spot: null };
    this.waits.push(row);
    this.recount(sessionId);
    return this.waitView(row);
  }
  async leaveList(place: Waiting): Promise<void> {
    this.need("list");
    const w = this.waits.find((x) => x.id === place.id);
    if (w === undefined) return;
    this.forWhom(this.forIdOf(w.person));
    w.state = "left";
    w.spot = null;
    this.recount(w.session);
  }
  /** Who the list books by itself: something they hold covers it, the rules are signed, nothing stops them. */
  private firstEligible(session: Session): Waits | undefined {
    const cutoff = this.listCutoff(session);
    if (cutoff === null || this.past(cutoff)) return undefined;
    return this.onList(session.id).find((w) => w.state === "waiting" && this.holdings(w.person, session).holdings.length > 0 && this.signed.has(w.person) && this.blockedUntil(w.person) === null);
  }
  async mayCancel(booking: Booking): Promise<CancelAnswer> {
    this.need("book");
    const b = this.own(booking.id);
    const v = this.view(b);
    const free = v.cancelUntil !== null && !this.past(v.cancelUntil);
    const late = b.way === "free" ? "late-nothing" : b.way === "pack" ? "late-credit" : b.way === "single" ? "late-price" : this.studioRow.fee === null ? "late-nothing" : "late-fee";
    return { outcome: free ? "free" : late, way: b.way, used: v.used, fee: this.studioRow.fee, until: v.cancelUntil, excusable: late === "late-fee" && !free };
  }
  private own(bookingId: string): Made {
    const b = this.made.find((x) => x.id === bookingId);
    if (b === undefined || b.state !== "booked") throw new Refused({ why: "over" });
    this.forWhom(this.forIdOf(b.person));
    return b;
  }
  async cancel(booking: Booking, read: CancelAnswer, _reasonToShow: boolean): Promise<{ byStudio: boolean }> {
    this.need("book");
    const b = this.own(booking.id);
    const answer = await this.mayCancel(booking);
    if (read.outcome === "free" && answer.outcome !== "free") throw new Late(answer);
    const session = this.session(b.session);
    const next = session.free <= 0 ? this.firstEligible(session) : undefined;
    b.state = answer.outcome === "free" ? "cancelled" : "late_cancelled";
    b.refilled = next !== undefined && b.state === "late_cancelled";
    this.recount(b.session);
    if (next === undefined) return { byStudio: false };
    const h = this.holdings(next.person, session).holdings[0]!;
    next.state = "booked";
    this.put(b.session, next.person, h.way, h.key, b.spot, true);
    return { byStudio: false };
  }
  async saveBorn(born: string, forId: string | null): Promise<void> {
    this.need("age");
    const id = this.forWhom(forId);
    this.people.set(id, { ...this.people.get(id)!, born });
    this.ageless.delete(id);
  }
  async offer(sessionId: string): Promise<Offer | null> {
    this.need("list");
    const me = this.self;
    const w = this.waits.find((x) => x.session === sessionId && x.person === me && x.offeredAt !== null);
    if (w === undefined) return null;
    const session = this.session(sessionId);
    const type = this.houseFacts.types.find((t) => t.id === session.typeId);
    const late = w.offerUntil === null || this.past(w.offerUntil);
    return {
      sessionId, state: w.state === "offered" && !late ? "open" : late ? "late" : "taken", offeredAt: w.offeredAt, until: w.offerUntil, spot: w.spot,
      holding: this.holdings(me, session).holdings[0] ?? null, dropIn: this.dropInList.find((d) => d.name === type?.dropIn?.name) ?? null, cancel: { until: session.cancelUntil, free: session.cancelUntil !== null && !this.past(session.cancelUntil) },
    };
  }
  async takeOffer(sessionId: string): Promise<OfferDone> {
    this.need("list");
    const offer = await this.offer(sessionId);
    if (offer === null || offer.state === "taken") return { kind: "taken" };
    if (offer.state === "late") return { kind: "late" };
    const w = this.waits.find((x) => x.session === sessionId && x.person === this.who)!;
    const spot = w.spot;
    w.state = "booked";
    w.spot = null;
    const row = this.put(sessionId, w.person, offer.holding?.way ?? "single", offer.holding?.key ?? null, spot, true);
    return { kind: "booked", booking: this.view(row), paid: offer.holding === null ? (offer.dropIn?.price ?? null) : null };
  }
  async passOffer(sessionId: string): Promise<void> {
    this.need("list");
    const w = this.waits.find((x) => x.session === sessionId && x.person === this.self);
    if (w === undefined) return;
    w.state = "left";
    w.spot = null;
    this.recount(sessionId);
  }
  async pass(forId: string | null): Promise<PassAnswer> {
    this.need("pass");
    const person = this.forWhom(forId);
    const ahead = this.made
      .filter((b) => b.person === person && b.state === "booked")
      .map((b) => ({ b, s: this.session(b.session) }))
      .filter(({ s }) => !this.past(s.endsAt))
      .sort((x, y) => x.s.startsAt.localeCompare(y.s.startsAt))
      .map(({ b, s }): Pass => {
        const validFrom = after(s.startsAt, -60);
        return { bookingId: b.id, forId, title: s.title, startsAt: s.startsAt, endsAt: s.endsAt, roomId: s.roomId, locationId: s.locationId, spot: b.spot, validFrom, validTo: s.endsAt, code: this.past(validFrom) ? sampleCode(b.id) : null };
      });
    const isToday = (p: Pass) => dayIn(p.startsAt, SAMPLE_ZONE) === this.today;
    return { today: ahead.find(isToday) ?? null, next: ahead.find((p) => !isToday(p)) ?? null };
  }
  async feed(): Promise<string> {
    this.need("feed");
    return `https://hafenlicht.example/feed/m/${sampleCode(`${this.self}-${String(this.feedNo)}`).toLowerCase()}`;
  }
  async resetFeed(): Promise<string> {
    this.need("feed");
    this.feedNo += 1;
    return this.feed();
  }

  // ── money ──
  private withdrawUntil(madeAt: Moment): string | null {
    const until = addDays(dayIn(madeAt, SAMPLE_ZONE), 14);
    return this.studioRow.profile === "other" || until < this.today ? null : until;
  }
  private minimumEnds(m: { start: string }, plan: Plan): string | null {
    return plan.minimum === null ? null : addDays(addMonths(m.start, plan.minimum), -1);
  }
  private memberView(m: HeldMembership, me: string): MembershipView {
    const plan = this.plan(m.plan);
    const pays = m.payer === me;
    const minimum = this.minimumEnds(m, plan);
    const extra = EXTRA.mandates[m.id];
    const running = m.state === "active";
    const withdrawUntil = pays && m.state !== "ended" ? this.withdrawUntil(m.madeAt) : null;
    const actions: MembershipAction[] = [];
    if (pays) {
      if (running && plan.pause !== null && m.service === "stripe") actions.push("pause");
      if (m.state !== "ended" && m.service === "stripe") actions.push("manage");
      if (m.state === "ending") actions.push("undo-cancel");
      else if (m.state !== "ended") actions.push("cancel");
      if (withdrawUntil !== null) actions.push("withdraw");
      if (m.offer !== null) actions.push("accept-price");
    }
    return {
      id: m.id, planId: plan.id, plan: plan.name, forName: m.member === me ? null : firstOf(this.name(m.member)), state: m.state as MembershipView["state"], price: m.price, joinedAt: m.madeAt, startsOn: m.state === "scheduled" ? m.start : null,
      firstCharge: m.state === "scheduled" ? { amount: m.price + (plan.joiningFee ?? 0), on: m.start } : null, paidThrough: m.paidThrough, endsOn: m.endsOn, cancelledAt: m.cancelledAt, minimumEnds: minimum, minimumOver: minimum !== null && minimum < this.today,
      service: m.service, mandate: m.service !== "gocardless" ? null : { ref: extra?.ref ?? `MD-${sampleCode(m.id).slice(0, 8)}`, state: "active", nextDebit: extra?.nextDebit ?? (m.paidThrough === null ? null : addDays(m.paidThrough, 1)), noticeDays: 3 },
      renewalDay: Number(m.start.slice(8)), pause: m.pause === null ? null : { ...m.pause, used: m.pausesUsed, perYear: plan.pause?.perYear ?? 1 },
      priceOffer: pays && m.offer !== null ? { from: m.price, to: m.offer.to, on: m.offer.on, askedAt: m.offer.askedAt } : null, actions, withdrawUntil,
    };
  }
  private packView(p: HeldPack, me: string): PackView {
    const product = this.product(p.product);
    const left = product.classes - this.used(p);
    const withdrawn = this.returned.some((w) => w.pack === p.id);
    const state = withdrawn ? "withdrawn" : left <= 0 ? "used" : p.usableFrom !== null && p.usableFrom > this.today ? "waiting" : "ready";
    return {
      id: p.id, name: product.name, forName: p.for === me ? null : firstOf(this.name(p.for)), from: p.holder === me ? null : firstOf(this.name(p.holder)), classes: product.classes, left: Math.max(0, left), usableFrom: p.usableFrom, until: this.packUntil(p), boughtAt: p.boughtAt,
      orderId: p.id, places: product.locations, withdrawUntil: p.holder === me && p.online && state !== "withdrawn" && state !== "used" ? this.withdrawUntil(p.boughtAt) : null, state, endedAt: p.endedAt,
    };
  }
  async wallet(): Promise<Wallet> {
    const me = this.self;
    const receipts = (studio.money as unknown as { id: string; at: string; kind: string; product: string; ref: string; payer: string; provider?: string; gross: number }[])
      .filter((m) => m.payer === me && m.gross > 0)
      .sort((a, b) => b.at.localeCompare(a.at))
      .map((m) => {
        const ship = this.memberships.find((x) => x.id === m.ref);
        const pack = this.packs.find((x) => x.id === m.ref);
        const whose = ship?.member ?? pack?.for ?? me;
        const from = m.at.slice(0, 10);
        const booked = this.made.find((b) => b.id === m.ref || this.fees.some((f) => f.id === m.ref && f.booking === b.id));
        return {
          id: m.id, what: ship !== undefined ? this.plan(ship.plan).name : pack !== undefined ? this.product(pack.product).name : booked !== undefined ? this.session(booked.session).title : m.product,
          flatFee: this.fees.some((f) => f.id === m.ref),
          span: ship !== undefined ? { from, to: addDays(addMonths(from, 1), -1) } : null, forName: whose === me ? null : firstOf(this.name(whose)), paidAt: at(m.at), service: SERVICES[m.provider ?? ""] ?? null, amount: euros(m.gross), document: true,
        };
      });
    return {
      memberships: this.memberships.filter((m) => m.payer === me || m.member === me).map((m) => this.memberView(m, me)),
      packs: this.packs.filter((p) => p.holder === me || p.for === me).map((p) => this.packView(p, me)),
      fees: this.fees.filter((f) => f.person === me && (f.state === "waiting" || f.state === "unpaid")).map((f) => { const s = this.session(this.made.find((b) => b.id === f.booking)!.session); return { id: f.id, title: s.title, classAt: s.startsAt, amount: f.amount, state: f.state as "waiting" | "unpaid", sentAt: f.sentAt, waiveUntil: f.waiveUntil }; }),
      payOnline: true,
      owed: this.debts.filter((d) => d.person === me && !d.paid).map((d) => ({ id: d.id, amount: d.amount, bankCharge: d.bankCharge, total: d.amount + d.bankCharge, period: d.period })),
      receipts,
      withdrawals: this.returned.filter((w) => w.person === me).map((w) => ({ id: w.id, what: this.product(this.packs.find((p) => p.id === w.pack)!.product).name, receivedAt: w.receivedAt, used: w.used, of: this.product(this.packs.find((p) => p.id === w.pack)!.product).classes, paid: w.paid, refund: w.refund, refundBy: w.refundBy, refundedAt: w.refundedAt, sentTo: masked(this.people.get(me)!.email ?? "") })),
    };
  }
  private mine(id: string): HeldMembership {
    const m = this.memberships.find((x) => x.id === id);
    if (m === undefined || m.payer !== this.self) throw new Refused({ why: "ask" });
    return m;
  }
  async mayPause(id: string): Promise<PauseAnswer> {
    this.need("pause");
    const m = this.mine(id);
    const plan = this.plan(m.plan);
    const policy = plan.pause;
    if (policy === null) throw new Refused({ why: "ask" });
    let starts = addDays(m.paidThrough ?? m.start, 1);
    while (addDays(this.today, policy.noticeDays) > starts) starts = addMonths(starts, 1);
    const ends = this.minimumEnds(m, plan);
    return {
      membershipId: id, perYear: policy.perYear, left: Math.max(0, policy.perYear - m.pausesUsed), startsOn: starts, fee: policy.fee, noticeDays: policy.noticeDays, movesTerm: policy.movesTerm,
      lengths: Array.from({ length: policy.max - policy.min + 1 }, (_, i) => policy.min + i).map((periods) => ({ periods, until: addDays(addMonths(starts, periods), -1), minimumEnds: ends === null ? null : policy.movesTerm ? addMonths(ends, periods) : ends })),
    };
  }
  async pause(id: string, periods: number): Promise<{ url: string | null }> {
    this.need("pause");
    const m = this.mine(id);
    const answer = await this.mayPause(id);
    const length = answer.lengths.find((l) => l.periods === periods);
    if (length === undefined || answer.left === 0) throw new Refused({ why: "ask" });
    m.pause = { from: answer.startsOn, until: length.until, fee: answer.fee, paidAt: this.moment };
    m.pausesUsed += 1;
    // What was booked with it for those days is let go, as a cancel in time.
    for (const b of this.made) {
      const day = dayIn(this.session(b.session).startsAt, SAMPLE_ZONE);
      if (b.with === m.id && b.state === "booked" && day >= m.pause.from && day <= m.pause.until) b.state = "cancelled";
    }
    this.recount();
    return { url: null };
  }
  async payDue(): Promise<{ url: string | null }> {
    return { url: null };
  }
  async payPause(): Promise<{ url: string | null }> {
    return { url: null };
  }
  async resume(id: string): Promise<{ url: string | null }> {
    const m = this.mine(id);
    m.pause = null;
    m.state = "active";
    return { url: null };
  }
  async answerPrice(id: string, accept: boolean): Promise<void> {
    const m = this.mine(id);
    if (accept && m.offer !== null) m.price = m.offer.to;
    m.offer = null;
  }
  async keep(id: string): Promise<{ url: string | null }> {
    const m = this.mine(id);
    Object.assign(m, { state: "active", endsOn: null, cancelledAt: null });
    return { url: null };
  }
  async manage(): Promise<{ url: string | null }> {
    return { url: null };
  }
  async pay(what: { fee: string } | { owed: string }): Promise<{ url: string | null }> {
    if ("fee" in what) this.fees.find((f) => f.id === what.fee && f.person === this.self)!.state = "paid";
    else {
      this.debts.find((d) => d.id === what.owed && d.person === this.self)!.paid = true;
      for (const m of this.memberships) if (m.payer === this.who && m.state === "past_due") m.state = "active";
    }
    return { url: null };
  }
  async receipt(id: string): Promise<Blob> {
    return new Blob([`${this.studioRow.name}\n${id}\n`], { type: "text/plain" });
  }
  async joinTerms(input: JoinInput): Promise<JoinTerms | null> {
    this.need("plan" in input.what ? "join" : "sell");
    this.reach();
    const link = "link" in input.what ? EXTRA.links[input.what.link] : undefined;
    if ("link" in input.what && (link === undefined || link.person !== this.who)) return null;
    const packId = link?.pack ?? ("pack" in input.what ? input.what.pack : null);
    const plan = "plan" in input.what ? this.planList.find((p) => p.id === (input.what as { plan: string }).plan) : undefined;
    const pack = packId === null ? undefined : this.packList.find((p) => p.id === packId);
    const thing = plan ?? pack;
    if (thing === undefined) return null;
    if (plan?.guardiansOnly === true && this.who !== null && (input.forId === null || !this.childrenOf(this.who).includes(input.forId))) return null;
    const signer = input.forId ?? this.who;
    const dates = (startsOn: string): JoinDates => ({
      startsOn, minimumEnds: plan === undefined ? null : this.minimumEnds({ start: startsOn }, plan), firstCharge: { amount: thing.price + (plan?.joiningFee ?? 0), on: plan === undefined ? this.today : startsOn },
      remindBy: plan === undefined ? null : addDays(addMonths(startsOn, 6), -7), coolingOffUntil: addDays(this.today, 14),
    });
    return {
      kind: plan === undefined ? "pack" : "plan", id: thing.id, forId: input.forId, price: thing.price,
      newOnly: false,
      services: [{ service: "stripe", noticeDays: null, pause: plan?.pause != null }, { service: "paypal", noticeDays: null, pause: false }, { service: "gocardless", noticeDays: 3, pause: false }],
      asksEarly: this.studioRow.profile !== "us", askBorn: this.who !== null && this.ageless.has(this.who), minor: false, early: dates(this.today), // The day it is made is not counted and the fourteenth runs to its end: the fifteenth is the first after them.
      later: dates(addDays(this.today, 15)), rules: signer === null || this.signed.has(signer) ? null : this.rulesNow, signed: signer === null ? null : (this.signed.get(signer) ?? null),
      health: plan !== undefined, prepared: link === undefined ? null : { at: at(link.at) },
    };
  }
  async join(input: JoinInput, consent: JoinConsent): Promise<JoinDone> {
    const me = this.self;
    const terms = await this.joinTerms(input);
    if (terms === null) throw new Refused({ why: "ask" });
    const person = this.forWhom(terms.forId);
    if (terms.rules !== null) {
      if (consent.signature === null) throw new Refused({ why: "ask" });
      this.signed.set(person, this.moment);
    }
    const early = consent.early || !terms.asksEarly;
    const dates = early ? terms.early : terms.later;
    if (terms.kind === "pack") this.packs.push({ id: this.next("pack"), product: terms.id, holder: me, for: person, usedEarlier: 0, boughtAt: this.moment, online: true, usableFrom: early ? null : dates.startsOn, endedAt: null, service: consent.service });
    else this.memberships.push({ id: this.next("m"), plan: terms.id, member: person, payer: me, state: early ? "active" : "scheduled", start: dates.startsOn, madeAt: this.moment, early, service: consent.service ?? "stripe", location: this.people.get(person)!.home ?? this.houseFacts.locations[0]!.id, price: terms.price, paidThrough: early ? addDays(addMonths(dates.startsOn, 1), -1) : null, endsOn: null, cancelledAt: null, pause: null, pausesUsed: 0, offer: null });
    return { kind: "done", startsOn: dates.startsOn };
  }

  // ── leaving ──
  async cancelContract(form: CancelForm): Promise<CancelReceipt> {
    this.reach();
    return { ...form, receivedAt: this.moment, sentTo: masked(form.email) };
  }
  async withdrawable(): Promise<Withdrawable[]> {
    const wallet = await this.wallet();
    return [
      ...wallet.memberships.filter((m) => m.withdrawUntil !== null).map((m): Withdrawable => ({ kind: "membership", id: m.id, name: m.forName === null ? m.plan : `${m.plan} · ${m.forName}`, madeAt: m.joinedAt, price: m.price, until: m.withdrawUntil! })),
      ...wallet.packs.filter((p) => p.withdrawUntil !== null).map((p): Withdrawable => ({ kind: "pack", id: p.id, name: p.forName === null ? p.name : `${p.name} · ${p.forName}`, madeAt: p.boughtAt, price: this.product(this.packs.find((x) => x.id === p.id)!.product).price, until: p.withdrawUntil! })),
    ];
  }
  /** What is booked ahead with something withdrawn from goes, and a late cancel ahead counts for nothing. */
  private clearAhead(held: string): void {
    for (const b of this.made)
      if (b.with === held && (b.state === "booked" || b.state === "late_cancelled") && !this.past(this.session(b.session).startsAt)) {
        b.state = "cancelled";
        this.recount(b.session);
      }
  }
  async withdraw(what: Withdrawable, _name: string, email: string): Promise<WithdrawReceipt> {
    const me = this.self;
    if (what.kind === "membership") {
      const m = this.mine(what.id);
      m.state = "ended";
      m.endsOn = this.today;
      this.clearAhead(m.id);
      return { receivedAt: this.moment, what: this.plan(m.plan).name, used: null, of: null, paid: null, refund: null, sentTo: masked(email) };
    }
    const pack = this.packs.find((p) => p.id === what.id && p.holder === me);
    if (pack === undefined) throw new Refused({ why: "ask" });
    const product = this.product(pack.product);
    this.clearAhead(pack.id);
    const used = this.used(pack);
    const refund = Math.round((product.price * (product.classes - used) * 100) / product.classes) / 100;
    pack.endedAt = this.moment;
    this.returned.push({ id: this.next("wd"), person: me, pack: pack.id, receivedAt: this.moment, used, paid: product.price, refund, refundBy: addDays(this.today, 14), refundedAt: null });
    return { receivedAt: this.moment, what: product.name, used, of: product.classes, paid: product.price, refund, sentTo: masked(email) };
  }
  async withdrawNotice(notice: Notice, _language: string, _key: string): Promise<NoticeReceipt> {
    this.reach();
    this.notices.push(notice);
    return { ...notice, number: `WD-${String(1000 + this.notices.length)}`, receivedAt: this.moment };
  }
  async proof(ref: string): Promise<ProofPage | null> {
    this.need("proof");
    this.reach();
    const r = this.requests[ref];
    if (r === undefined || r.person !== this.who) return null;
    const until = at(r.until);
    return { plan: this.plan(this.memberships.find((m) => m.id === r.membership)!.plan).name, request: ref, receivedAt: at(r.receivedAt), until, state: r.decided ? "decided" : this.past(until) ? "expired" : r.file !== null ? "sent" : "open", file: r.file === null || r.decided ? null : { name: r.file.name, at: at(r.file.at) } };
  }
  async sendProof(ref: string, file: File): Promise<ProofPage> {
    this.need("proof");
    const page = await this.proof(ref);
    if (page === null || page.state === "decided" || page.state === "expired") throw new Refused({ why: "over" });
    const now = this.moment;
    this.requests[ref]!.file = { name: file.name, at: `${dayIn(now, SAMPLE_ZONE)} ${new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: SAMPLE_ZONE }).format(new Date(now))}` };
    return (await this.proof(ref))!;
  }

  // ── the account ──
  async account(): Promise<AccountView> {
    const me = this.self;
    return { rules: { version: this.rulesNow.version, from: this.rulesNow.publishedAt, signedAt: this.signed.get(me) ?? null, body: this.rulesNow.body }, health: await this.health(null), keptSignedIn: this.kept };
  }
  async saveDetails(details: { name: string; phone: string | null; homeLocationId: string | null }): Promise<void> {
    const p = this.people.get(this.self)!;
    this.people.set(p.id, { ...p, name: details.name.trim(), phone: details.phone, home: details.homeLocationId ?? p.home });
  }
  async keepHome(locationId: string): Promise<void> {
    const p = this.who === null ? undefined : this.people.get(this.who);
    if (p !== undefined && p.home === null) this.people.set(p.id, { ...p, home: locationId });
  }
  async saveLanguage(language: string): Promise<void> {
    if (this.who !== null) this.people.set(this.who, { ...this.people.get(this.who)!, language });
  }
  async health(forId: string | null): Promise<HealthView | null> {
    if (!this.has("health")) return null;
    const said = this.healthSaid.get(this.forWhom(forId));
    return {
      form: { ...HEALTH_FORM, consent: `I explicitly agree that ${this.studioRow.name} may use my answers about my health so the instructor can adapt exercises for me.` },
      given: said === undefined ? null : { seen: said.on, waiting: false, yours: false, lines: linesOf(HEALTH_FORM.questions, said.values), values: said.values, confirmedOn: said.on, keptUntil: addMonths(said.on, 12) }, stop: null, both: false,
    };
  }
  async saveHealth(values: HealthValues, _version: number, _language: string, forId: string | null): Promise<"kept"> {
    this.need("health");
    this.healthSaid.set(this.forWhom(forId), { values, on: this.today });
    return "kept";
  }
  async agreeHealth(_what: "agree" | "confirm", _version: number, _seen: string, forId: string | null): Promise<void> {
    const said = this.healthSaid.get(this.forWhom(forId));
    if (said !== undefined) said.on = this.today;
  }
  async dropHealth(forId: string | null): Promise<void> {
    this.need("health");
    this.healthSaid.delete(this.forWhom(forId));
  }
  async download(): Promise<{ blob: Blob; filename: string }> {
    const data = { me: await this.me(), bookings: await this.bookings(), wallet: await this.wallet() };
    return { blob: new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), filename: "my-data.json" };
  }
  async erase(): Promise<{ kept: number }> {
    const mine = this.memberships.filter((m) => m.payer === this.self);
    if (mine.some((m) => m.state !== "ended" && m.state !== "ending")) throw new StillPaying({ reason: "running", until: null });
    const ending = mine.filter((m) => m.state === "ending" && m.endsOn !== null && m.endsOn > (m.paidThrough ?? "") && m.endsOn > this.today).map((m) => m.endsOn!).sort().at(-1);
    if (ending !== undefined) throw new StillPaying({ reason: "ends-later", until: ending });
    const kept = (await this.wallet()).packs.filter((p) => (p.left ?? 0) > 0 && p.state !== "withdrawn").length;
    this.who = null;
    return { kept };
  }
  async addChild(name: string, born: string): Promise<void> {
    this.need("family");
    const me = this.self;
    const id = this.next("child");
    this.people.set(id, { id, name: name.trim(), email: null, phone: null, born, home: this.people.get(me)!.home, language: "en-US" });
    this.links.push({ guardian: me, child: id, since: this.moment });
  }
  async saveMessages(m: Messages): Promise<void> {
    this.reach();
    const p = this.people.get(this.self)!;
    this.people.set(p.id, { ...p, phone: m.phone });
    this.messages.set(p.id, m);
  }
  /** The desk adds a child and names the guardian, who has not answered yet. */
  deskAddsChild(guardian: string, name: string, born: string): void {
    const id = this.next("child");
    this.people.set(id, { id, name, email: null, phone: null, born, home: this.people.get(guardian)!.home, language: "en-US" });
    this.asked.push({ id: this.next("link"), guardian, child: id });
  }
  async confirmChild(linkId: string): Promise<void> {
    this.reach();
    const at = this.asked.findIndex((l) => l.id === linkId && l.guardian === this.self);
    if (at < 0) throw new Refused({ why: "ask" });
    const [link] = this.asked.splice(at, 1);
    this.links.push({ guardian: link!.guardian, child: link!.child, since: this.moment });
  }
  /** Five mails a day to addresses somebody types, as on a real studio's page. */
  private mailed = 0;
  private ask(): void {
    if (this.mailed >= 5) throw new TooMany();
    this.mailed += 1;
  }
  async takeBackLogin(childId: string): Promise<void> {
    this.need("family");
    this.forWhom(childId);
    if (this.teens[childId]?.since != null) throw new Refused({ why: "ask" });
    delete this.teens[childId];
  }
  async inviteTeen(childId: string, email: string): Promise<void> {
    this.need("family");
    this.forWhom(childId);
    this.ask();
    this.teens[childId] = { invitedAt: this.moment, since: null, email: email.trim() };
  }
  async inviteGuardian(childId: string): Promise<void> {
    this.need("family");
    this.forWhom(childId);
    this.reach();
    this.ask();
  }
  async answerLink(): Promise<void> {
    this.need("family");
  }
}

/** The one question the sample studio asks. A real one writes its own in Forms. */
const HEALTH_FORM = { language: "en-US", intro: null, version: 1, questions: [{ id: "q1", kind: "long", label: "What should your instructor know?", help: null, required: false, choices: [], shownFor: null }] as HealthQuestion[] };

/** A code for the sample's passes and links: made from what it is for, and no secret of anybody's. */
export function sampleCode(seed: string): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let h = 2166136261;
  let out = "";
  for (let i = 0; i < 16; i += 1) {
    h = Math.imul(h ^ (seed.charCodeAt(i % seed.length) + i), 16777619) >>> 0;
    out += letters[h % letters.length]!;
  }
  return out;
}

export const sampleWorld = (options?: WorldOptions): SampleWorld => new SampleWorld(options);
