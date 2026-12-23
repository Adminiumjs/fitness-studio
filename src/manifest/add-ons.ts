/**
 * The add-ons the app works with. None is required: free classes and places paid outside Adminium run without any. Each
 * feature below is off until its add-on is there.
 *
 *   Offers              packs, intro offers and gift cards, spent on a booking in the same save as the place.
 *   Forms & surveys     health questions a member may answer for whoever teaches them.
 *   Holiday calendars   public holidays, to close on.
 *   Earnings            the instructors' pay lines, one a class.
 *   Invoices            invoices and credit notes.
 *   Stripe, PayPal      memberships, packs and single classes paid online.
 *   GoCardless          memberships and packs paid by direct debit.
 */
import { l } from "./labels.ts";

/** The add-ons released beside this version: a pack good from a day and at some locations, health questions, the calendars. */
export const RANGE = "^1.0.57";

export const PACKS = "packs";
export const GIFT_CARDS = "gift-cards";
export const EARNINGS = "earnings";

export const ADD_ONS = {
  suggests: [
    { key: "offers", range: RANGE, checked: true, reason: l("Packs, intro offers and gift cards") },
    { key: "earnings", range: RANGE, checked: true, reason: l("Instructors' pay, one line a class") },
    { key: "payments-stripe", range: RANGE, checked: false, reason: l("Memberships and packs paid by card") },
    { key: "payments-paypal", range: RANGE, checked: false, reason: l("Memberships and packs paid through PayPal") },
    { key: "payments-gocardless", range: RANGE, checked: false, reason: l("Memberships and packs paid by direct debit") },
    { key: "forms", range: RANGE, checked: false, reason: l("Health questions for whoever teaches a member") },
    { key: "holiday-calendars", range: RANGE, checked: false, reason: l("Public holidays to close on") },
    { key: "invoices", range: RANGE, checked: false, reason: l("Invoices and credit notes") },
  ],
  features: [
    { id: PACKS, label: l("Packs"), requires: ["offers"] },
    { id: GIFT_CARDS, label: l("Gift cards"), requires: ["offers"] },
    { id: EARNINGS, label: l("Instructors' pay"), requires: ["earnings"] },
  ],
};
