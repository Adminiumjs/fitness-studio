/**
 * Rows Adminium makes: a child's pack on the order their guardian made, and, when a booking ends badly, a mark, and the flat fee where the studio charges one. Once a booking,
 * from the booking's own answer (`marks`, `charges_fee`), so an excuse or a place filled again before makes neither.
 *
 * A fee is asked of whoever pays: the member, or a child's guardian. A parent who still pays the membership and no longer
 * follows the child is asked for none, since the fee would tell them where the child was; staff decide.
 */
const FEE = { when: { table: "bookings", column: "charges_fee", to: [1] }, make: "fees", link: "booking_id", values: { payer_id: { from: "payer_id" }, amount: { from: "class_fee_amount" } } };

interface Issue { key: string; when: { table: string; column: string; to: number[] }; where: { column: string; in: (number | string)[] }[]; make: string; link: string; values: Record<string, { from: string }> }
export const ISSUES: Issue[] = [
  {
    key: "mark",
    when: { table: "bookings", column: "marks", to: [1] },
    make: "strikes",
    link: "booking_id",
    where: [{ column: "way", in: ["membership"] }],
    values: { person_id: { from: "person_id" }, kind: { from: "state" } },
  },
  { key: "fee", ...FEE, where: [{ column: "pays_themself", in: [1] }] },
  { key: "fee-of-a-guardian", ...FEE, where: [{ column: "pays_themself", in: [0] }, { column: "payer_link_id.state", in: ["active"] }] },
  // Bought by a guardian: the order names the child, and its one line follows from it.
  { key: "pack-for-a-child", when: { table: "orders", column: "child_pack", to: [1] }, where: [{ column: "state", in: ["open"] }], make: "order_lines", link: "order_id", values: { pack_product_id: { from: "child_pack_id" } } },
];
