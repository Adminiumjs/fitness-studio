/** Every e-mail or text the studio sends of its own. Adminium's own membership mails are not in the list. */
export const MAIL_KINDS = {
  // booking
  booked: "Booked",
  reminder: "Reminder",
  booking_cancelled: "Booking cancelled",
  class_cancelled: "Class cancelled",
  substitute: "Another instructor",
  class_moved: "Class moved",
  // the waiting list
  list_joined: "On the waiting list",
  list_booked: "Moved up and booked",
  list_offer: "A place to claim",
  list_skipped: "Skipped on the list",
  list_closed: "Waiting list closed",
  // marks and fees
  no_show: "Missed class",
  late_cancel: "Cancelled late",
  blocked: "Booking paused",
  fee: "Flat fee",
  fee_waived: "Flat fee waived",
  // buying
  receipt: "Purchase",
  pack_low: "Pack running low",
  pack_ending: "Pack ending",
  first_visit: "After the first visit",
  withdrawal: "Withdrawal received",
  withdrawal_notice: "Withdrawal sent by form: receipt",
  owed: "Payment came back",
  // contracts and data
  proof_link: "Upload link for a proof",
  house_rules: "House rules changed",
  consent_again: "Confirm a consent again",
  deletion: "Data to be deleted",
  // memberships
  pause_fee: "Pause: fee to pay",
  pause_ending: "Pause ending",
  resumed: "Membership running again",
  price_asked: "New price asked",
  price_reminder: "New price: a reminder",
  // guardians
  child_booked: "A child's class booked",
  child_added: "Child added",
  teen_invited: "Teenager invited",
  came_of_age: "Eighteenth birthday",
  // direct debits
  mandate_active: "Direct debit set up",
  debit_failed: "Direct debit failed",
  debit_returned: "Direct debit returned",
  mandate_again: "New direct debit needed",
  // staff
  staff_substitute: "Staff: you teach a class",
  staff_cancelled: "Staff: class cancelled",
  staff_no_pay_rule: "Staff: no pay rule",
  owner_digest: "Staff: morning summary for the owner",
  manager_digest: "Staff: morning summary for a location",
};
