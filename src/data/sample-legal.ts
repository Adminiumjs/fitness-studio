/**
 * The sample studio's own legal texts, in the small Markdown of Adminium's legal pages. Drafts for a made-up studio: a real
 * one writes its own in Adminium, and no app ships them.
 */
import type { LegalShelf } from "./port.ts";

const FROM = "2026-10-01T07:00:00Z";
const text = (body: string) => ({ body: body.trim(), version: 3, publishedAt: FROM, language: "en-US" });

export const SAMPLE_LEGAL: LegalShelf = {
  notice: text(`
Hafenlicht Studio GmbH is a made-up studio that shows how this app works.

## Address
Bahrenfelder Str. 1, 22765 Hamburg

## Contact
hallo@hafenlicht.example, +49 40 0000 0000

## Represented by
Katrin Vogel
`),
  terms: text(`
## Who we are
Hafenlicht Studio GmbH, Bahrenfelder Str. 1, 22765 Hamburg. Hafenlicht Studio is the seller of every membership, pack and drop-in.

## Memberships
Unlimited 12: €119.00 a month, joining fee €39.00, minimum 12 months (total for the minimum term €1,467.00), then monthly with one month's notice. Valid at all locations.

Eight a Month: €89.00 a month for 8 classes, minimum 3 months (total for the minimum term €267.00), then monthly with one month's notice. Valid at all locations.

Flex Unlimited: €149.00 a month, no minimum term, one month's notice. Valid at all locations.

Winterhude Four: €49.00 a month for 4 classes at Winterhude only, no minimum term, one month's notice.

Kids Dance: €35.00 a month per child, for Kids Dance at Winterhude. A parent or guardian joins, pays and books for the child. One month's notice.

You can cancel by the "Cancel a contract" link on every page, by e-mail or by letter. You never need to sign in to cancel.

## When a membership starts
If you ask for an early start when you join, your membership starts at once. If you don't, it starts on day 15 after you join, and the first payment is taken then. The minimum term counts from the start.

## Pausing
Unlimited 12 only: you can pause it yourself in your account 2 times a year, for 1 to 2 months each, asked at least 7 days ahead. A pause costs €15.00, paid before it starts. A pause does not move the end of your minimum term. Pausing yourself isn't available for memberships paid by PayPal or GoCardless; ask the studio. If we pause one of these for you, you keep the days you have paid for and can take the pause back while they last. After that you sign up again when you want to go on.

## Packs and drop-ins
Ten Classes: €220.00 for 10 classes, valid 12 months from your first class, at all locations.

Five Classes: €120.00 for 5 classes, valid 12 months from your first class, at all locations.

Reformer Five: €160.00 for 5 classes, valid 12 months from your first class, at Ottensen only, Reformer classes only.

Intro offer "Three for €39": 3 classes, valid 3 months, for people who have not booked or bought with us before.

Drop-ins: Reformer €34.00, mat, yoga and barre €26.00, paid online by card or PayPal when you book.

## Booking and cancelling
You can cancel a booking free of charge until 12 hours before the class. After that, a pack keeps the class as used, and a membership booking counts a late mark. 3 late marks or no-shows in 30 days block booking for 7 days.

## Flat fee for a late cancel or no-show
If you cancel a class booked with your membership less than 12 hours before it starts, or do not come, we charge a flat fee of €10.00 for the lost place. We send you a payment link; we never charge your card on our own.

There is no fee if your place was filled from the waiting list, or if you told us before the class that you can't come for a reason you can show.

You may show that we lost nothing or much less; then you pay only that.

## Price changes
A new price applies to your running membership only if you accept it. If you keep your price, we may end the membership with one month's notice after its minimum term.

## Ending for a serious reason
You can end a membership early for a serious reason, for example if you can no longer train for the long term. Choose "extraordinary" on the cancel page. We may ask for a document; it does not need to name the reason.
`),
  privacy: text(`
## Who is responsible
Hafenlicht Studio GmbH, Bahrenfelder Str. 1, 22765 Hamburg, hallo@hafenlicht.example.

## What we keep
Your name, e-mail, phone if you give it, your home location, your bookings, check-ins, signatures of the house rules, and what you bought. Payments run on Stripe, PayPal or GoCardless; we never see your card or bank details.

## Health answers
Answering health questions is optional and needs your separate, explicit consent; joining and booking never depend on it. Only the instructors of the classes you book, from the day before to the day of the class, and the studio owner can read them. They are never sent by e-mail, exported or shown in reports. We delete them when you withdraw your consent, 30 days after your last membership or pack ends, or 12 months after you last confirmed them. Legal basis: Article 9(2)(a) GDPR.

## Children
A child under 16 has no login: a parent or guardian adds the child, books, pays and signs for them, and gives any consent. From 16 a guardian can give a teen their own login; the teen can book with what the guardian bought for them and can't buy. Instructors see an age band, not a date of birth. To see or erase a child's data, ask through the guardian's account.

## How long we keep it
Bookings and payments as tax law requires; staff notes 30 days after your last membership, pack or class, or six months after you asked us something and never came; a document for a serious-reason cancel is deleted once the studio has decided.

## Your rights
You can download your data and ask us to erase it from your account, and complain to the Hamburg data protection authority.
`),
  withdrawal: text(`
You can withdraw from a contract you made online within 14 days without giving a reason. The period runs from the day the contract is made.

To withdraw, use "Withdraw from contract" on our website: give your name, the contract, and where we send the receipt, then press "Confirm withdrawal". You can also tell us by e-mail or letter.

We refund what you paid within 14 days of receiving your withdrawal, by the way you paid.

If you asked for your membership to start early, you pay a proportionate amount for the days up to your withdrawal. For a class pack you asked to use early, the right ends once every class is used; before that you pay for the classes used.
`),
  accessibility: text(`
Hafenlicht Studio's booking pages aim to meet WCAG 2.2 level AA.

Known gaps: none recorded. Tell us if something doesn't work for you and we will help you book another way.

Contact: hallo@hafenlicht.example, +49 40 0000 0000.

If we don't answer within a reasonable time, you can contact the market surveillance authority for accessibility.
`),
};
