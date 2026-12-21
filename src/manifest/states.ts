/**
 * The life of every row that has one, kept by Adminium for every writer: a move not listed here is refused, whoever
 * sends it.
 */
import { setting } from "./columns.ts";
import { DESK, MANAGER } from "./role-keys.ts";

const states = (column: string, initial: string, moves: Record<string, unknown[]>, more: Record<string, unknown> = {}) => ({ column, initial, moves, ...more });

/** Until the cut-off of the class, or a later moment for somebody moved up from the list, or the start when neither is set. */
const CUT_OFF = { column: "promoted_free_until", or: [{ column: "cancel_until" }, { column: "starts_at" }] };
const STARTS = { column: "starts_at" };
/** The class is still open to changes: planned, or taught and within its corrections. */
const OPEN_CLASS = { linked: [{ via: "session_id", where: [{ column: "state", in: ["planned", "taught"] }] }] };
const PLANNED_CLASS = { linked: [{ via: "session_id", where: [{ column: "state", eq: "planned" }] }] };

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
      lock: { when: ["settled", "cancelled"], except: ["change_note"] },
      noDelete: { when: ["taught", "settled", "cancelled"] },
    },
  ),
  bookings: states(
    "state",
    "booked",
    {
      held: [{ to: "booked", requires: { where: [{ column: "due", lte: 0 }] } }, { to: "lapsed", requires: { noPaymentInFlight: true } }, "class_cancelled"],
      booked: [
        "attended",
        { to: "no_show", requires: { time: { after: STARTS } } },
        { to: "cancelled", requires: { time: { before: CUT_OFF } } },
        { to: "late_cancelled", requires: { time: { after: CUT_OFF, before: STARTS } } },
        { to: "class_cancelled", roles: [MANAGER, DESK] },
      ],
      // The corrections: somebody marked missed who came, and the other way round.
      attended: [{ to: "no_show", roles: [MANAGER, DESK, "instructor"], requires: OPEN_CLASS }],
      no_show: [{ to: "attended", requires: OPEN_CLASS }],
      // Booked again: the same row, before the class starts.
      cancelled: [{ to: "booked", requires: { ...PLANNED_CLASS, time: { before: STARTS } } }],
      late_cancelled: [{ to: "booked", requires: { ...PLANNED_CLASS, time: { before: STARTS } } }],
      class_cancelled: [],
      lapsed: [{ to: "held", requires: { ...PLANNED_CLASS, time: { before: STARTS } } }, { to: "booked", requires: { ...PLANNED_CLASS, time: { before: STARTS } } }],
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
    waiting: ["offered", "booked", "skipped", "left", "closed"],
    offered: ["booked", "waiting", "left", "closed"],
    booked: [],
    skipped: ["waiting"],
    left: ["waiting"],
    closed: [],
  }),
  fees: states(
    "state",
    "waiting",
    {
      waiting: ["unpaid", "waived"],
      unpaid: ["paid", { to: "waived", requires: { noPaymentInFlight: true } }],
      paid: ["refunded"],
      waived: [],
      refunded: [],
    },
    { timed: [{ from: "waiting", to: "unpaid", at: { column: "waive_until" } }], noDelete: { when: ["unpaid", "paid", "waived", "refunded"] } },
  ),
  owed: states("state", "unpaid", { unpaid: ["paid", { to: "waived", requires: { noPaymentInFlight: true } }], paid: [], waived: [] }, { noDelete: { when: ["unpaid", "paid", "waived"] } }),
  pauses: states("state", "booked", { unpaid: ["booked", "dropped"], booked: ["running", "dropped"], running: ["over"], over: [], dropped: [] }, { starts: ["unpaid"] }),
  orders: states(
    "state",
    "open",
    {
      open: [{ to: "paid", requires: { where: [{ column: "due", lte: 0 }] } }, { to: "lapsed", requires: { noPaymentInFlight: true } }],
      paid: ["withdrawn", "refunded", "returned"],
      lapsed: [],
      withdrawn: [],
      refunded: [],
      returned: ["paid"],
    },
    {
      timed: [{ from: "open", to: "lapsed", at: { column: "pay_until" }, waitsForPayment: true }],
      noDelete: { when: ["paid", "withdrawn", "refunded", "returned"] },
    },
  ),
  withdrawals: states("state", "received", { received: ["refunded", "refused"], refunded: [], refused: [] }),
  guardian_links: states("state", "invited", { invited: ["active", "ended"], active: ["ended"], ended: [] }),
  // One published version at a time is the screen's to keep; a published text is never changed.
  house_rules: states("state", "draft", { draft: ["current"], current: ["replaced"], replaced: [] }, { lock: { when: ["current", "replaced"], except: [] }, noDelete: { when: ["current", "replaced"] } }),
};
