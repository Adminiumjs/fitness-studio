/**
 * The demo's one studio: the member's sample and the staff's sample kept in step, so what a member does on their phone is
 * on the desk's screen, and what the door or an instructor does is on the member's. Both samples judge by their own rules;
 * nothing here decides who is booked, what it costs or what is paid. Nothing is sent and nobody is charged: there is no
 * server.
 *
 * The clock is the sample's and moves when the card says so. What Adminium does by itself when a moment comes is done
 * here for the one thing the demo shows: a class marked as taught settles 48 hours after its end.
 *
 * Demo build only.
 */
import type { Booking, MemberPort } from "../data/port.ts";
import { yes, num, str, type Row } from "../data/rows.ts";
import { SAMPLE_MOMENT } from "../data/sample.ts";
import { sampleCode, SampleWorld } from "../data/sample-world.ts";
import { Keeper } from "../staff/keep.ts";
import type { StaffPort } from "../staff/port.ts";
import { openStudio, sampleStaff, type SharedStudio } from "../staff/sample.ts";

export const LENA = "lena";
export const JANA = "jana";
export const PAULA = "paula";
export const ANNA = "anna";
/** The desk at each location, and the tablet by Ottensen's door. */
export const DESK: Record<string, string> = { L1: "mia", L2: "emre" };
export const KIOSK = "kiosk-o";
/** The place somebody gives up in the full class. */
const SPOT = "R7";
/** How long before her class Lena stands at the door. */
const ARRIVES_MS = 15 * 60_000;

/** What came of a place given up: read back from both sides' rows, for the words that tell it. */
export interface MovedUp {
  /** Who gave the place up, whether late, and whether they lost nothing by it after all. */
  by: string;
  late: boolean;
  spared: boolean;
  person: string;
  name: string;
  session: string;
  title: string;
  startsAt: string;
  spot: string | null;
  uses: string | null;
  left: number | null;
}

/** The member's calls after which the desk's rows are brought up to date, and the desk's after which the member's are. */
const MEMBER_WRITES = new Set<string>(["book", "cancel", "joinList", "leaveList", "takeOffer", "passOffer", "sign", "pause"]);
const DESK_WRITES = ["book", "giveUp", "moveSpot", "letIn", "signRules"] as const;

export class DemoWorld {
  readonly member: SampleWorld;
  readonly studio: SharedStudio;
  /** The full class Lena waits for, Anna's class that is over and not marked, and the one Jana books for Paula. */
  readonly full: string;
  readonly taught: string;
  readonly kids: string;
  private readonly keep: Keeper;
  private readonly desks = new Map<string, StaffPort>();
  /** A booking made on one side has another id on the other. */
  private readonly rowOf = new Map<string, string>();
  private readonly settled = new Set<string>();
  private clock = SAMPLE_MOMENT;
  movedUp: MovedUp | null = null;

  constructor() {
    this.member = new SampleWorld({ as: LENA });
    this.studio = openStudio();
    this.keep = new Keeper(this.studio.tables, () => this.clock, "Adminium", this.studio.made);
    const kids = this.member.made.find((b) => b.person === PAULA && b.state === "booked");
    const full = this.member.waits.find((w) => w.person === LENA && w.state === "waiting");
    const over = this.keep.list("sessions").find((s) => s["instructor_id"] === ANNA && s["state"] === "planned" && Date.parse(String(s["ends_at"])) <= this.clock);
    if (kids === undefined || full === undefined || over === undefined) throw new Error("the sample has no class for one of the demo's moves");
    [this.full, this.taught, this.kids] = [full.session, String(over["id"]), kids.session];
    // The sample has Paula in already; here Jana is still to book her.
    this.member.made.splice(this.member.made.indexOf(kids), 1);
    this.member.recount();
    this.keep.remove("bookings", kids.id);
  }

  now(): number {
    return this.clock;
  }
  private session(id: string): Row {
    return this.keep.find("sessions", id)!;
  }

  // ── the clock ──
  /** At the desk's afternoon, at the door a quarter of an hour before Lena's class, and when Anna's class settles. */
  get start(): number {
    return SAMPLE_MOMENT;
  }
  get door(): number {
    return Date.parse(String(this.session(this.full)["starts_at"])) - ARRIVES_MS;
  }
  get settles(): number {
    return Date.parse(String(this.session(this.taught)["settles_at"]));
  }
  setClock(to: number): void {
    this.clock = to;
    this.member.setNow(new Date(to).toISOString());
    for (const s of this.keep.list("sessions")) {
      const id = String(s["id"]);
      const at = str(s["settles_at"]);
      if (s["state"] === "taught" && at !== null && Date.parse(at) <= to) {
        this.keep.update("sessions", id, { state: "settled" }, "owner");
        this.settled.add(id);
      } else if (this.settled.has(id) && at !== null && Date.parse(at) > to) {
        // Back before it settled: the line it posted is gone again.
        s["state"] = "taught";
        this.keep.copyAgain("sessions", id, []);
        this.settled.delete(id);
      }
    }
    this.toMember();
  }

  // ── the two sides ──
  /** The member's calls, on this studio. A new object each time, so the screens read again. */
  memberPort(): MemberPort {
    return new Proxy<MemberPort>(this.member, {
      get: (target, key) => {
        const value: unknown = Reflect.get(target, key, target);
        if (typeof value !== "function") return value;
        if (!MEMBER_WRITES.has(String(key))) return value.bind(target) as unknown;
        return async (...args: unknown[]) => {
          const done: unknown = await (value as (...a: unknown[]) => Promise<unknown>).apply(target, args);
          this.toDesk();
          return done;
        };
      },
    });
  }
  /** Somebody of the studio's staff, with the rights of their role. */
  staffPort(as: string): StaffPort {
    if (!this.desks.has(as)) this.desks.set(as, sampleStaff(as, { clock: () => this.clock, studio: this.studio }));
    const port = this.desks.get(as)!;
    const then = <A extends unknown[], T>(call: (...args: A) => Promise<T>) => async (...args: A): Promise<T> => {
      const done = await call(...args);
      this.toMember();
      return done;
    };
    const desk = { ...port.desk };
    for (const k of DESK_WRITES) Object.assign(desk, { [k]: then(port.desk[k] as (...args: unknown[]) => Promise<unknown>) });
    return { ...port, create: then(port.create), update: then(port.update), remove: then(port.remove), desk };
  }

  private toDesk(): void {
    const { made, waits, signed } = this.member;
    const patchOf = (b: (typeof made)[number]): Row => ({ state: b.state, spot_id: b.spot, way: b.way, membership_id: b.way === "membership" ? b.with : null, promoted: b.promoted });
    const known = (b: (typeof made)[number]) => this.keep.find("bookings", this.rowOf.get(b.id) ?? b.id);
    for (const [person, at] of signed) {
      const rules = this.keep.list("house_rules").find((r) => r["state"] === "current");
      if (rules === undefined || this.keep.find("people", person) === undefined || this.keep.list("rule_signatures").some((r) => r["person_id"] === person && r["rules_id"] === rules["id"])) continue;
      this.keep.create("rule_signatures", { person_id: person, rules_id: rules["id"], typed_name: str(this.keep.find("people", person)?.["name"]), signed_at: at, where: "online" });
    }
    // Places given up first: they are free before anybody is put on them.
    const changed = made.filter((b) => { const row = known(b); return row !== undefined && (row["state"] !== b.state || row["spot_id"] !== (b.spot ?? row["spot_id"])); });
    for (const b of changed.sort((x, y) => Number(x.state === "booked") - Number(y.state === "booked"))) {
      const id = String(known(b)!["id"]);
      this.keep.update("bookings", id, b.state === "booked" ? patchOf(b) : { state: b.state, refilled: b.refilled }, "owner");
      this.spend(id, b.way, b.with);
    }
    for (const b of made.filter((x) => known(x) === undefined && this.keep.find("people", x.person) !== undefined)) {
      const s = this.session(b.session);
      const starts = Date.parse(String(s["starts_at"]));
      const price = num(s["drop_in_price"]) ?? 0;
      const row = this.keep.create("bookings", {
        ...patchOf(b), session_id: b.session, person_id: b.person, booked_by_id: b.by, channel: b.promoted ? "list" : "online", proved: true, pass_code: sampleCode(b.id),
        ...(b.promoted ? { promoted_free_until: new Date(starts - (num(this.keep.setting("promoted_free_minutes")) ?? 0) * 60_000).toISOString() } : {}),
        ...(b.way === "pack" ? { line_discount: price, discount: price } : {}),
      });
      this.rowOf.set(b.id, String(row["id"]));
      this.spend(String(row["id"]), b.way, b.with);
    }
    // Whoever left and came back stands on the list once: by their last line.
    for (const w of waits.filter((x, i) => !waits.some((y, j) => j > i && y.session === x.session && y.person === x.person))) {
      if (this.keep.find("people", w.person) === undefined) continue;
      const row = this.keep.list("waiting_list").filter((r) => r["session_id"] === w.session && r["person_id"] === w.person).at(-1);
      const over = row !== undefined && ["booked", "closed"].includes(String(row["state"]));
      if (over && w.state === "waiting") this.keep.remove("waiting_list", String(row["id"]));
      if (row === undefined || (w.state === "waiting" && over)) this.keep.create("waiting_list", { session_id: w.session, person_id: w.person, joined_at: w.joinedAt, state: "waiting" });
      else if (row["state"] !== w.state && row["state"] !== "lapsed") this.keep.update("waiting_list", String(row["id"]), { state: w.state }, "owner");
    }
  }
  private spend(id: string, way: string, held: string | null): void {
    if (way === "pack" && held !== null) this.studio.spends.set(id, held);
    else this.studio.spends.delete(id);
  }

  private toMember(): void {
    const { made, waits, signed } = this.member;
    const idOf = new Map([...this.rowOf].map(([mine, theirs]) => [theirs, mine]));
    for (const r of this.keep.list("bookings")) {
      const id = String(r["id"]);
      const mine = made.find((b) => b.id === (idOf.get(id) ?? id));
      const now = { state: r["state"] as Booking["state"], spot: str(r["spot_id"]), refilled: yes(r["refilled"]), promoted: yes(r["promoted"]) };
      if (mine !== undefined) Object.assign(mine, now);
      else {
        const way = r["way"] as "membership" | "pack" | "single";
        made.push({ id, session: String(r["session_id"]), person: String(r["person_id"]), way, with: way === "membership" ? str(r["membership_id"]) : (this.studio.spends.get(id) ?? null), by: String(r["booked_by_id"]), desk: true, ...now });
      }
    }
    for (const r of this.keep.list("waiting_list")) {
      const w = waits.filter((x) => x.session === r["session_id"] && x.person === r["person_id"]).at(-1);
      if (w !== undefined && r["state"] !== "lapsed") w.state = r["state"] as (typeof w)["state"];
    }
    for (const r of this.keep.list("rule_signatures")) if (!signed.has(String(r["person_id"])) && this.keep.list("house_rules").some((h) => h["state"] === "current" && h["id"] === r["rules_id"])) signed.set(String(r["person_id"]), String(r["signed_at"]));
    this.member.takeSessions(this.keep.list("sessions"));
  }

  // ── the moves the card makes for somebody else ──
  private async as<T>(person: string, run: (port: MemberPort) => Promise<T>): Promise<T> {
    const before = await this.member.me();
    this.member.signInAs(person);
    try {
      return await run(this.memberPort());
    } finally {
      this.member.signInAs(before?.id ?? null);
    }
  }
  /** Whoever holds the place in the full class cancels it, as they would on their own phone; the list does the rest. */
  async memberCancels(): Promise<void> {
    const theirs = this.member.made.find((b) => b.session === this.full && b.spot === SPOT && b.state === "booked" && !b.promoted);
    if (theirs === undefined) return;
    await this.as(theirs.person, async (port) => {
      const booking = (await port.bookings()).find((b) => b.id === theirs.id)!;
      await port.cancel(booking, await port.mayCancel(booking), false);
    });
    const next = this.member.made.find((b) => b.session === this.full && b.spot === SPOT && b.state === "booked");
    if (next === undefined) return;
    const row = this.keep.find("bookings", theirs.id)!;
    const s = this.session(this.full);
    const pack = next.way === "pack" ? await this.as(next.person, async (port) => (await port.wallet()).packs.find((p) => p.id === next.with)) : undefined;
    this.movedUp = {
      by: this.nameOf(theirs.person), late: row["state"] === "late_cancelled",
      spared: num(row["gives_back"]) === 1 && !this.keep.list("strikes").some((x) => x["booking_id"] === theirs.id && num(x["counts"]) === 1),
      person: next.person, name: this.nameOf(next.person), session: this.full, title: String(s["title"]), startsAt: String(s["starts_at"]), spot: next.spot, uses: pack?.name ?? null, left: pack?.left ?? null,
    };
  }
  /** The code on Lena's pass, as her phone shows it now. */
  async passCode(): Promise<string | null> {
    return this.as(LENA, async (port) => (await port.pass(null)).today?.code ?? null);
  }
  /** Anna marks her morning class as taught, with whoever was checked in. */
  async markTaught(): Promise<void> {
    if (this.session(this.taught)["state"] === "planned") await this.staffPort(ANNA).update("sessions", this.taught, { state: "taught" });
  }
  private nameOf(person: string): string {
    return str(this.keep.find("people", person)?.["name"]) ?? "";
  }
}
