/**
 * Rows Adminium makes when a booking ends badly: a mark, and the flat fee where the studio charges one. Once a booking,
 * from the booking's own answer (`marks`, `charges_fee`), so an excuse or a place filled again before makes neither.
 */
export const ISSUES = [
  {
    key: "mark",
    when: { table: "bookings", column: "marks", to: [1] },
    make: "strikes",
    link: "booking_id",
    values: { person_id: { from: "person_id" }, kind: { from: "state" } },
  },
  {
    key: "fee",
    when: { table: "bookings", column: "charges_fee", to: [1] },
    make: "fees",
    link: "booking_id",
    values: { payer_id: { from: "booked_by_id" }, amount: { from: "class_fee_amount" } },
  },
];
