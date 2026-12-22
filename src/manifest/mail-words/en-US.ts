/**
 * The studio's e-mails and texts in English. The layout is `../emails.ts`; a language is only these words, so none can
 * lose a line another has. A mark in braces is a value, filled by `emails.ts` (`MARKS`):
 *
 *   {T} the class · {D} its day · {DAY} its date in full · {H} its time · {WHO} who is booked · {STUDIO} the studio
 *   {PM} minutes before a class · {SC} {SD} {SB} the rule for late cancels · {UD} {UH} until when something is open · {N} classes · {A} an amount · {P} a membership plan · {NAME} somebody
 *
 * A class mail goes to the person and to their guardians, so it names who is booked and never says "you are booked".
 * No mail names a reason, anything about health, or what somebody else owes.
 */
export const EN_US = {
  label: {
    who: "For", when: "When", where: "Where", address: "Address", teacher: "With", spot: "Spot", way: "Booked with", free: "Free to cancel until",
    before: "Before", now: "Now", stops: "The list stops", cls: "Class", toPay: "To pay", total: "Total", vat: "VAT included", paid: "Paid", gift: "Gift card", price: "Price", term: "Total for the minimum term", joining: "Joining fee",
    paidTo: "Paid up to", from: "From", until: "Until", received: "Received", used: "Classes used", refund: "You get back", by: "At the latest by", debit: "Returned debit",
    bank: "Charged to us by your bank", earlyUse: "Use before the 14 days are over", earlyStart: "Start before the 14 days are over", booked: "Booked",
    payHow: "Please ask the studio how to pay.",
  },
  button: {
    classes: "See my classes", timetable: "See the timetable", prices: "See the prices", membership: "Open my membership", account: "Open my account", pay: "Pay now", claim: "Take the place", buy: "Look at it and buy", document: "Send a document",
    staff: "Open the studio",
  },
  why: {
    cls: "You get this e-mail because you, or a child you look after, booked a class at {STUDIO} or are waiting for one.",
    account: "You get this e-mail because you have an account at {STUDIO}.",
    staff: "You get this e-mail because you work at {STUDIO}.",
  },
  mail: {
    booked: { s: "Booked: {T}, {D}, {H}", p: "The place is booked.", h: "{T} is booked", b: "The pass appears in the account {PM} minutes before the class." },
    reminder: { s: "Reminder: {T}, {D}, {H}", p: "See you soon.", h: "Reminder: {T}" },
    booking_cancelled: { s: "Cancelled: {T}, {D}, {H}", p: "It was cancelled in time.", h: "The booking is cancelled", b: "It was cancelled in time. What it used or cost comes back." },
    class_cancelled: { s: "Cancelled by the studio: {T}, {D}, {H}", p: "We are sorry. This class won’t take place.", h: "We had to cancel {T}", b: "We are sorry. This class won’t take place.", member: "Nothing was used from the membership.", other: "What the booking used or cost comes back." },
    substitute: { s: "{T}, {D}: now with {NAME}", p: "Time and place stay the same.", h: "{NAME} teaches {T}", b: "Another instructor takes this class. Time and place stay the same." },
    class_moved: { s: "{T} has moved: {D}, {H}", p: "The booking moves with it.", h: "{T} has moved", b: "The booking moves with it. You don’t have to do anything." },
    list_joined: { s: "On the waiting list: {T}, {D}, {H}", p: "We write as soon as a place comes free.", h: "On the waiting list for {T}", b: "If a place comes free in time, we book it with your pack or membership. If you have neither for this class, we offer you the place for a short time. Until then nothing is used." },
    list_booked: { s: "A place came free: {T}, {D}, {H}", p: "It is booked from the waiting list.", h: "{T} is booked", b: "A place came free, and we booked it from the waiting list." },
    list_offer: { s: "Take your place by {UH}: {T}, {D}", p: "After that it goes to the next person.", h: "A place is free until {UH}", b: "Take it by {UD}, {UH}. After that it goes to the next person on the list." },
    list_skipped: { s: "A place came free, but we couldn’t book it: {T}, {D}", p: "Nothing was used.", h: "We couldn’t book the place", b: "A place came free in {T}. We found no pack or membership for it, or there was too little time to offer it. Nothing was used." },
    list_closed: { s: "The waiting list has closed: {T}, {D}, {H}", p: "Nothing was used.", h: "The waiting list has closed", b: "No place came free in time. Nothing was used.", off: "The studio cancelled this class. Nothing was used." },
    no_show: { s: "We missed {WHO}: {T}, {D}", p: "The booking wasn’t checked in.", h: "We missed {WHO} at {T}", b: "{WHO} was booked and wasn’t checked in." },
    late_cancel: { s: "Cancelled late: {T}, {D}, {H}", p: "Free cancellation had already ended.", h: "The booking was cancelled late", b: "Free cancellation had ended before." },
    consequence: { mark: "This counts as a late cancel or missed class. After {SC} within {SD} days, booking stops for {SB} days.", fee: "You may get a pay link for a flat fee of {A} after the class. There is no fee if somebody takes the place.", kept: "The class or its price isn’t given back, unless somebody takes the place.", tell: "If there was a serious reason, tell the studio. “For a serious reason” is enough: please leave out the details." },
    blocked: { s: "Booking is paused until {UD}", p: "From then on you can book again.", h: "You can book again from {UD}", b: "There were {SC} late cancels or missed classes within {SD} days. Until {UD} no new classes can be booked. Classes that are already booked stay booked." },
    fee: { s: "Flat fee of {A}: {T}, {D}", p: "What it is for, and how to pay.", h: "A flat fee for {T}", b: "The booking for this class was cancelled late or missed.", less: "You can show us that we lost nothing, or much less. Just reply to this e-mail.", own: "We never take the money by ourselves." },
    fee_waived: { s: "No fee for {T}, {D}", p: "You don’t have to pay anything.", h: "There is no fee", b: "We don’t charge a flat fee for this class. You don’t have to pay anything." },
    purchase_link: { s: "Ready for you at {STUDIO}", p: "Look at it, tick what applies, and pay on your phone.", h: "Ready for you to buy", b: "The studio put this together for you: {A}. Open it, read the facts, tick what applies and pay there. It is open until {UD}. If you don’t want it, there is nothing to do. If you didn’t ask for it, please tell the studio." },
    receipt: { s: "Your purchase at {STUDIO}", p: "This e-mail confirms your contract. Please keep it.", h: "Thank you for your purchase", b: "This e-mail confirms your contract. Please keep it." },
    first_visit: { s: "How was your class?", p: "We hope you enjoyed it.", h: "How was your class, {FIRST}?", b: "We hope you enjoyed it. If you’d like to come more often, have a look at our packs and memberships." },
    withdrawal: { s: "We received your withdrawal", p: "This e-mail is your receipt.", h: "We received your withdrawal", b: "This e-mail is your receipt. Please keep it. You get the money back the way you paid." },
    owed: { s: "Please pay {A}: your bank returned a debit", p: "You can book again once it is paid.", h: "Your bank returned a debit", b: "You can book new classes again once this is paid. Classes that are already booked stay booked." },
    house_rules: { s: "New house rules at {STUDIO}", p: "We ask you to sign them with your next booking.", h: "Our house rules have changed", b: "The new version applies from now on. You can read it in your account, and we ask you to sign it with your next booking." },
    member_welcome: { s: "Your membership: {P}", p: "This e-mail confirms your contract. Please keep it.", h: "Welcome to {STUDIO}", b: "This e-mail confirms your contract. Please keep it." },
    member_failed: { s: "Your payment for {P} didn’t go through", p: "Please check how you pay.", h: "Your payment didn’t go through", b: "We couldn’t collect the payment for {P}. Please check how you pay, so that you can keep booking." },
    member_lapsed: { s: "Your membership {P} is on hold", p: "The last payments didn’t go through.", h: "Your membership is on hold", b: "The last payments for {P} didn’t go through. You can book again once they are paid." },
    member_ending: { s: "Your membership {P} is ending", p: "You can book until its last day.", h: "Your membership is ending", b: "{P} is cancelled. You can book until its last day." },
    member_ended: { s: "Your membership {P} has ended", p: "Thank you for training with us.", h: "Your membership has ended", b: "{P} has ended. Thank you for training with us.", data: "We keep payment records for as long as the law requires. If you don’t want an account with us any more, you can delete it there." },
    pause_fee: { s: "Pay {A} to pause your membership", p: "The pause starts once this is paid.", h: "One more step to your pause", b: "Your pause starts once the fee is paid." },
    pause_booked: { s: "Your pause is booked: from {FD} to {UD}", p: "Nothing is charged during the pause.", h: "Your pause is booked", b: "During the pause nothing is charged and no classes can be booked. Classes you booked for that time are cancelled at no cost." },
    pause_ending: { s: "Your pause ends on {UD}", p: "After that your membership continues.", h: "Your pause ends on {UD}", b: "After that your membership continues, the next payment is due, and you can book again." },
    resumed: { s: "Your membership continues", p: "You can book again.", h: "Welcome back", b: "Your pause is over and your membership continues. You can book again." },
    proof_link: { s: "About your contract {P} at {STUDIO}", p: "You can send us one document.", h: "You can send us a document", b: "We have your request to end {P} at once. If you have a document for it, you can send it through your account until {UD}: one file, a PDF or a picture. It is up to you. Without one, the studio decides on what you wrote, and may find that the reason isn’t shown. The document needn’t say why.", only: "Only the studio’s owner sees it, and it is deleted once the studio has decided. Please don’t send it by e-mail." },
    debit_failed: { s: "Your bank took back a payment for {P}", p: "You don’t have to do anything yet.", h: "Your bank took back a payment", b: "Your bank took back the payment of {A} for {P}. The studio writes to you if anything is still open." },
    child_added: { s: "{NAME} is in your account", p: "You book, pay and sign for them.", h: "{NAME} is in your account", b: "You now book, pay and sign for {NAME}. If you didn’t add them, please tell the studio." },
    guardian_confirm: { s: "Please confirm: you look after {NAME}", p: "One press in your account is enough.", h: "Please confirm that you look after {NAME}", b: "The studio noted you as the parent or guardian of {NAME}. Please confirm it in your account. After that you can book, pay and sign for them. If this isn’t right, please tell the studio." },
    link_asked: { s: "Somebody asks for a guardian link", p: "One press in your account answers it.", h: "A guardian link waits for a yes", b: "Somebody asked for a link between your account and another one at {STUDIO}: a parent or guardian, and a child or teenager. If you were asked, please answer it in your account. If you asked for it yourself, there is nothing to do." },
    of_age_asked: { s: "May your guardian go on?", p: "You are of age now, so you decide.", h: "You are of age now, so you decide", b: "Your parent or guardian could book and sign for you until now. Please say in your account whether that goes on. Without your yes, the link ends in {OA} days." },
    came_of_age: { s: "{NAME} now looks after their own account", p: "The guardian link has ended.", h: "The guardian link has ended", b: "{NAME} is of age, so the guardian link has ended. {NAME} now books, pays and signs on their own." },
    staff_substitute: { s: "You teach {T}: {D}, {H}", p: "You are standing in for this class.", h: "You are standing in: {T}", b: "This class is now yours." },
    staff_cancelled: { s: "Cancelled: {T}, {D}, {H}", p: "Everybody who booked has been told.", h: "Your class is cancelled", b: "This class won’t take place. Everybody who booked has been told." },
    staff_no_pay_rule: { s: "No pay rule for {NAME}", p: "Their classes would not be paid.", h: "{NAME} has no pay rule", b: "{NAME} has classes in the timetable but no pay rule. Without one, those classes are not paid. You can add it under Instructors." },
  },
  digest: {
    s: "Today at {STUDIO}", p: "What is waiting today.", h: "Today", none: "None.",
    lapsed: "Memberships with an open payment: {C}", fees: "Flat fees that can still be dropped: {C}", owed: "Returned debits not paid yet: {C}", today: "Classes today and tomorrow: {C}",
  },
  text: {
    reminder_text: "{STUDIO}: {T} on {D} at {H}, {PLACE}.",
    list_booked_text: "{STUDIO}: a place came free. {T} on {D} at {H} is booked. Free to cancel until {UH}.",
    list_offer_text: "{STUDIO}: a place is free in {T} on {D} at {H}. Take it in your account by {UH}.",
    class_cancelled_text: "{STUDIO}: {T} on {D} at {H} is cancelled. We are sorry.",
  },
};
export type MailWords = typeof EN_US;
