/**
 * The life of every row that has one, kept by Adminium for every writer: a move not listed here is refused, whoever
 * sends it.
 */
import { setting } from "./columns.ts";
import { DESK, MANAGER } from "./role-keys.ts";

const states = (column: string, initial: string, moves: Record<string, unknown[]>, more: Record<string, unknown> = {}) => ({ column, initial, moves, ...more });

/**
 * Until the cut-off of the class, or the moment somebody moved up from the list was given: the later of the two, so a class
 * moved to another day takes nothing away. (`cancel_until` is never empty on a class: a studio with no cut-off has its start.)
 */
const CUT_OFF = { column: "promoted_free_until", or: [{ column: "cancel_until" }], latest: true };
const STARTS = { column: "starts_at" };
/** The class is still open to changes: planned, or taught and within its corrections. */
const OPEN_CLASS = { linked: [{ via: "session_id", where: [{ column: "state", in: ["planned", "taught"] }] }] };
const PLANNED_CLASS = { linked: [{ via: "session_id", where: [{ column: "state", eq: "planned" }] }] };

/** The class was called off: whatever became of the booking, it is closed and everything given back. */
const CLOSED = { to: "class_cancelled", roles: [MANAGER, DESK] };
/** Somebody came, missed it or cancelled late: given back only by calling the class itself off, never one booking of it. */
const CLOSED_WITH_CLASS = { ...CLOSED, requires: { linked: [{ via: "session_id", where: [{ column: "state", eq: "cancelled" }] }] } };

export const STATES: Record<string, Record<string, unknown>> = {
  // A cancelled class stays cancelled: its slot makes no other that day, and members were told.
  sessions: states(
    "state",
    "planned",
    {
      planned: [{ to: "taught", requires: { time: { after: STARTS } } }, "cancelled"],
      // Marked by mistake: back, while corrections run.
      taught: [{ to: "settled", requires: { time: { after: { column: "settles_at" } } } }, { to: "planned", undo: true }],
      settled: [],
      cancelled: [],
    },
    {
      timed: [{ from: "taught", to: "settled", at: { column: "settles_at" } }],
      lock: { when: ["settled", "cancelled"], except: ["change_note", "pay_late_code", "pay_elsewhere"] },
      noDelete: { when: ["taught", "settled", "cancelled"] },
    },
  ),
  bookings: states(
    "state",
    "booked",
    {
      held: [{ to: "booked", requires: { where: [{ column: "due", lte: 0 }] } }, { to: "lapsed", requires: { noPaymentInFlight: true } }, { ...CLOSED, requires: { noPaymentInFlight: true } }],
      booked: [
        "attended",
        { to: "no_show", requires: { ...OPEN_CLASS, time: { after: STARTS } } },
        // Paid a moment ago and not written down yet: the cancel is asked again, or its refund would find nothing to give.
        { to: "cancelled", requires: { time: { before: CUT_OFF }, noPaymentInFlight: true } },
        { to: "late_cancelled", requires: { time: { after: CUT_OFF, before: STARTS }, noPaymentInFlight: true } },
        { ...CLOSED, requires: { noPaymentInFlight: true } },
      ],
      // The corrections: somebody marked missed who came, and the other way round.
      attended: [{ to: "no_show", roles: [MANAGER, DESK, "instructor"], requires: OPEN_CLASS }, CLOSED_WITH_CLASS],
      no_show: [{ to: "attended", requires: OPEN_CLASS }, CLOSED_WITH_CLASS],
      // A late cancel taken back is the same row, before the class starts. One in time gave everything back: a new one is made.
      late_cancelled: [{ to: "booked", requires: { ...PLANNED_CLASS, time: { before: STARTS } } }, CLOSED_WITH_CLASS],
      cancelled: [],
      class_cancelled: [],
      lapsed: [],
    },
    {
      starts: ["held"],
      create: { requires: { ...PLANNED_CLASS, time: { before: { column: "ends_at", via: "session_id" } } } },
      timed: [
        { from: "held", to: "lapsed", at: { column: "held_until" }, waitsForPayment: true },
        // Nobody came: marked by itself, and corrected by whoever lets them in after all.
        { from: "booked", to: "no_show", at: { column: "starts_at", plus: { minutes: setting("no_show_minutes") } } },
      ],
      // Let in once: a second scan of one pass is refused, and says when the first was.
      strict: { show: ["came_at"] },
      // Kept on the roster, marked: never taken off it.
      noDelete: { when: ["booked", "attended", "no_show", "cancelled", "late_cancelled", "class_cancelled"] },
    },
  ),
  waiting_list: states("state", "waiting", {
    waiting: ["offered", "booked", "left", "closed"],
    offered: ["booked", "waiting", "left", "closed"],
    booked: ["waiting"],
    left: ["waiting"],
    closed: [],
  }),
  fees: states(
    "state",
    "waiting",
    {
      // Asked for only while the booking still charges it and no reason somebody gave waits for an answer.
      waiting: [{ to: "unpaid", requires: { where: [{ column: "still_charged", eq: 1 }, { column: "reason_open", eq: 0 }] } }, "waived"],
      // Paid is what its payments say, and no word of anybody's.
      unpaid: [{ to: "paid", requires: { where: [{ column: "due", lte: 0 }] } }, { to: "waived", requires: { noPaymentInFlight: true } }],
      paid: ["refunded"],
      // Somebody took the late cancel back and cancelled late again. The rule does this, and only to a fee that waived itself,
      // never to one that staff waived (`automations.ts`); a manager and the desk can't (`roles.ts`).
      waived: [{ to: "waiting", requires: { where: [{ column: "still_charged", eq: 1 }] } }],
      refunded: [],
    },
    { timed: [{ from: "waiting", to: "unpaid", at: { column: "waive_until" } }], noDelete: { when: ["unpaid", "paid", "waived", "refunded"] } },
  ),
  owed: states("state", "unpaid", { unpaid: [{ to: "paid", requires: { where: [{ column: "due", lte: 0 }] } }, { to: "waived", requires: { noPaymentInFlight: true } }], paid: [], waived: [] }, { noDelete: { when: ["unpaid", "paid", "waived"] } }),
  orders: states(
    "state",
    "open",
    {
      open: [{ to: "paid", requires: { where: [{ column: "due", lte: 0 }] } }, { to: "lapsed", requires: { noPaymentInFlight: true } }],
      paid: ["withdrawn", "refunded", "returned"],
      lapsed: [],
      withdrawn: [],
      refunded: [],
      // Its pack is void and none is made a second time: a new order is sold.
      returned: [],
    },
    {
      timed: [{ from: "open", to: "lapsed", at: { column: "pay_until" }, waitsForPayment: true }],
      // What was agreed to is what was paid for: the ticks stay as they were, and so do the lines.
      children: { order_lines: { via: "order_id", createIn: ["open"], changeIn: ["open"] } },
      lock: { when: ["paid", "lapsed", "withdrawn", "refunded", "returned"], except: ["classes_used", "location_id"] },
      noDelete: { when: ["paid", "withdrawn", "refunded", "returned"] },
    },
  ),
  withdrawals: states("state", "received", { received: ["refunded", "refused"], refunded: [], refused: [] }),
  // A child their guardian adds is linked at once. Nobody else can make an active link: it needs the guardian's proof, which
  // no role writes.
  guardian_links: states("state", "invited", { invited: ["active", "ended"], active: ["ended"], ended: [] }, { starts: ["active"] }),
  // One published version at a time is the screen's to keep; a published text is never changed.
  house_rules: states("state", "draft", { draft: ["current"], current: ["replaced"], replaced: [] }, { lock: { when: ["current", "replaced"], except: [] }, noDelete: { when: ["current", "replaced"] } }),
};
