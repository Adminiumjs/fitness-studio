/**
 * DRAFTS OF THE LEGAL TEXTS A STUDIO HAS TO WRITE, for Germany, the United Kingdom and the United States.
 *
 * NOT LEGAL ADVICE, AND READ BY NO LAWYER. Each is a place to start: the owner copies one into Admin → Legal texts (the
 * house rules start the app's own page), changes it to what the studio really does, and asks a lawyer in their own country
 * before it is published. What may be different for a studio is written down in `points.json`, which Settings › Law shows.
 * The app never publishes a draft, and no member sees one.
 *
 * Every text says what this app does and nothing it doesn't. `{hole}` is filled from the studio's own settings
 * (`filled`); a bracket `[…]` is for the owner. German says "du", like the pages, but for the withdrawal information:
 * its words are the law's own model (Anlage 1 zu Artikel 246a § 1 Absatz 2 Satz 2 EGBGB, as it stands since 19 June 2026),
 * taken word for word. A changed word loses what the model protects, so what the studio adds stands under a heading after it.
 */
import type { Row } from "../data/rows.ts";

export type DraftKind = "legal_notice" | "terms" | "withdrawal_info" | "privacy" | "accessibility" | "house_rules";
export type DraftProfile = "de" | "uk" | "us";
export interface Draft {
  profile: DraftProfile;
  kind: DraftKind;
  /** The one language it is written in. A legal text is not translated by a machine. */
  language: "de-DE" | "en-GB" | "en-US";
  body: string;
}

const NOTICE_DE = `
## Anbieter
{legal}
{address}

## Kontakt
E-Mail: {email}
Telefon: {phone}

## Vertreten durch
[Bei einer Gesellschaft: Rechtsform und Name der Geschäftsführung]

## Register und Steuer
[Registergericht und Registernummer, falls vorhanden]
[Umsatzsteuer-Identifikationsnummer oder Wirtschafts-Identifikationsnummer, falls vorhanden. Nie die Steuernummer]

## Streitbeilegung
[Pflicht, wenn du am 31. Dezember des letzten Jahres mehr als zehn Personen beschäftigt hast. Zum Beispiel: „Wir sind nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.“]
`;

const TERMS_DE = `
## 1. Mit wem du den Vertrag schließt
Dein Vertragspartner für jede Mitgliedschaft, Kurskarte und Einzelstunde ist {legal}, {address}.

## 2. Preise
Es gelten die Preise auf unserer Seite „Preise“. Dort stehen auch die Aufnahmegebühr, die Mindestlaufzeit, der Gesamtbetrag für die Mindestlaufzeit und die Standorte, an denen ein Tarif gilt.

## 3. Beginn einer Mitgliedschaft
Verlangst du beim Abschluss ausdrücklich einen früheren Beginn, beginnt die Mitgliedschaft sofort. Sonst beginnt sie am 15. Tag nach dem Abschluss. Die Mindestlaufzeit zählt ab dem Beginn.

## 4. Laufzeit und Kündigung
Nach der Mindestlaufzeit läuft die Mitgliedschaft auf unbestimmte Zeit weiter. Du kannst sie dann jederzeit mit einer Frist von einem Monat kündigen.

Kündigen kannst du über „Verträge hier kündigen“ unten auf jeder Seite, per E-Mail oder per Brief. Eine Anmeldung ist dafür nicht nötig. Das Recht, aus wichtigem Grund zu kündigen, bleibt unberührt. Wichtige Gründe können zum Beispiel eine längere Krankheit oder eine Schwangerschaft sein. Eine Diagnose verlangen wir nie.

## 5. Pausen
Ob und wie oft du pausieren kannst, steht bei deinem Tarif. Während einer Pause wird nichts abgebucht, und du kannst keine Kurse buchen. Das Ende der Mindestlaufzeit verschiebt sich durch eine Pause nicht. [Nur, wenn du es beim Tarif anders eingestellt hast: „Das Ende der Mindestlaufzeit verschiebt sich um die Tage der Pause.“]

## 6. Kurskarten und Einzelstunden
Wie viele Kurse eine Kurskarte enthält, wie lange sie gilt und für welche Kurse, steht beim Angebot. Eine Einzelstunde gilt für den einen gebuchten Termin.

## 7. Buchen und absagen
Du kannst einen Kurs bis {cancel_hours} Stunden vor Beginn kostenlos absagen. Danach kommt der genutzte Kurs oder sein Preis nicht zurück, außer jemand übernimmt deinen Platz oder du weist nach, dass uns dadurch kein Schaden entstanden ist.

Bei Mitgliedschaften zählt eine späte Absage oder ein verpasster Kurs als Vermerk. Bei {strikes_count} Vermerken innerhalb von {strikes_days} Tagen kannst du {strikes_block_days} Tage lang keine neuen Kurse buchen. Bereits gebuchte Kurse bleiben gebucht. Hattest du einen wichtigen Grund, zählt der Vermerk nicht. Eine Diagnose verlangen wir auch dafür nie.

## 8. Warteliste
Wird rechtzeitig ein Platz frei, buchen wir ihn mit deiner Kurskarte oder Mitgliedschaft und schreiben dir. Hast du für den Kurs keine, bieten wir dir den Platz für kurze Zeit an.

## 9. Pauschale bei später Absage
[Nur, wenn du eine Pauschale verlangst. Sie darf nicht höher sein als der Schaden, der dir üblicherweise entsteht.]

Sagst du einen Kurs, den du mit einer Mitgliedschaft gebucht hast, später als {cancel_hours} Stunden vor Beginn ab oder erscheinst du nicht, berechnen wir eine Ausfallpauschale von {fee_amount}. Du bekommst dafür einen Zahlungslink. Wir buchen nichts von selbst ab.

Die Pauschale entfällt, wenn dein Platz neu besetzt wurde oder du uns vor Kursbeginn wegen Krankheit oder eines anderen wichtigen Grundes abgesagt hast.

Du darfst nachweisen, dass uns kein oder ein wesentlich geringerer Schaden entstanden ist. Dann zahlst du nur diesen.

## 10. Kinder und Jugendliche
Für Kinder schließen die Sorgeberechtigten den Vertrag. Sie buchen, zahlen und unterschreiben die Hausordnung. Jugendliche ab {consent_age} Jahren können ein eigenes Konto bekommen, wenn die Sorgeberechtigten das wollen. Sie können damit buchen, aber nichts kaufen.

## 11. Zurückgegebene Zahlungen
Gibt deine Bank eine Abbuchung zurück, schuldest du den Betrag für das, was du genutzt hast. Bist du für die Rückgabe verantwortlich, kommen die Gebühren dazu, die uns die Bank dafür berechnet hat, und nichts darüber hinaus. Bis das bezahlt ist, kannst du keine neuen Kurse buchen.

## 12. Preisänderungen
Ein neuer Preis gilt für dich erst, wenn du ihm zugestimmt hast. Antwortest du nicht, bleibt dein Preis, wie er ist.

## 13. Haftung
Wir haften nach den gesetzlichen Vorschriften. Unsere Haftung für Schäden an Leben, Körper und Gesundheit sowie für Vorsatz und grobe Fahrlässigkeit ist nicht beschränkt.
`;

const WITHDRAWAL_DE = `
## Widerrufsbelehrung

### Widerrufsrecht
Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.

Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.

Um Ihr Widerrufsrecht auszuüben, müssen Sie uns ({legal}, {address}, Telefon: {phone}, E-Mail: {email}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder eine E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist.

Sie können Ihr Widerrufsrecht auch online unter „Vertrag widerrufen“ (unten auf jeder Seite unserer Website) ausüben. Wenn Sie diese Online-Funktion nutzen, übermitteln wir Ihnen auf einem dauerhaften Datenträger (z. B. durch eine E-Mail) unverzüglich eine Eingangsbestätigung mit Informationen zum Inhalt der Widerrufserklärung sowie dem Datum und der Uhrzeit ihres Eingangs.

Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.

### Folgen des Widerrufs
Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet.

Haben Sie verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen soll, so haben Sie uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem Sie uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichten, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.

## Wann das Widerrufsrecht erlischt oder nicht besteht
Bei einer Kurskarte erlischt Ihr Widerrufsrecht, wenn alle Kurse der Karte genutzt sind und Sie vor Beginn ausdrücklich zugestimmt und bestätigt haben, dass Sie Ihr Widerrufsrecht damit verlieren.

Für eine Einzelstunde an einem festen Termin besteht kein Widerrufsrecht (§ 312g Abs. 2 Nr. 9 BGB). Bis zum Ende der kostenlosen Absagefrist können Sie sie trotzdem absagen und bekommen den Preis zurück.
`;

const PRIVACY_DE = `
## Verantwortlich
{legal}, {address}, {email}

## Dein Konto
Wir speichern deinen Namen, deine E-Mail-Adresse, auf Wunsch deine Telefonnummer, deine Sprache und deinen Stammstandort. Wir brauchen das, um dich anzumelden und dir zu deinen Buchungen zu schreiben (Art. 6 Abs. 1 lit. b DSGVO).

## Buchungen und Zahlungen
Wir speichern, welche Kurse du buchst und besuchst, was du gekauft hast und deine Zahlungen. Wir brauchen das, um den Vertrag mit dir zu erfüllen (Art. 6 Abs. 1 lit. b DSGVO). Kartendaten sehen wir nie. Die Zahlung übernimmt [Zahlungsdienst]. Rechnungen und Zahlungsbelege bewahren wir so lange auf, wie das Steuerrecht es verlangt, in Deutschland acht bis zehn Jahre (Art. 6 Abs. 1 lit. c DSGVO).

## Kinder
Von Kindern speichern wir Namen und Geburtsdatum. Das geben die Sorgeberechtigten an. Kursleitungen sehen nur die Altersgruppe. Wir brauchen das für den Vertrag mit den Sorgeberechtigten (Art. 6 Abs. 1 lit. b DSGVO).

## Freiwillige Angaben zu deiner Gesundheit
Wenn du uns freiwillig etwas zu deiner Gesundheit schreibst, verarbeiten wir es nur mit deiner ausdrücklichen Einwilligung (Art. 9 Abs. 2 lit. a DSGVO), damit die Kursleitung Übungen für dich anpassen kann. Lesen dürfen es nur die Leitung deiner gebuchten Kurse und die Inhaberin bzw. der Inhaber des Studios. Du kannst die Einwilligung jederzeit in deinem Konto widerrufen. Dann löschen wir die Angaben sofort, sonst spätestens 30 Tage nach dem Ende deiner Mitgliedschaft.

## Kündigung aus wichtigem Grund
Lädst du dafür einen Nachweis hoch, öffnet ihn nur die Inhaberin bzw. der Inhaber des Studios. Schreib uns keine Diagnose, wir brauchen sie nicht. Wir löschen den Nachweis, sobald entschieden ist. Die Kündigung, die Entscheidung und ihr Datum bewahren wir [bis zum Ende des dritten Jahres danach] auf, falls es Streit darüber gibt (Art. 6 Abs. 1 lit. f DSGVO).

## Notizen unseres Teams
Unser Team notiert sich, was für deine Kurse wichtig ist, nie etwas über Gesundheit. Unser Interesse daran ist, dich gut zu betreuen (Art. 6 Abs. 1 lit. f DSGVO). Diese Notizen löschen wir 30 Tage nach dem Ende deiner letzten Mitgliedschaft oder Karte oder nach deinem letzten Kurs. Hast du nur bei uns angefragt, löschen wir sie nach [Frist, zum Beispiel sechs Monate].

## E-Mails und SMS
Zu deinen Kursen und Verträgen schreiben wir dir per E-Mail (Art. 6 Abs. 1 lit. b DSGVO). SMS und Angebote bekommst du nur, wenn du in deinem Konto zustimmst (Art. 6 Abs. 1 lit. a DSGVO). Das kannst du dort jederzeit ändern.

## Empfänger
[Hosting-Anbieter, E-Mail-Dienst, SMS-Dienst, Zahlungsdienst, jeweils mit Sitz. Sitzt einer außerhalb der EU: auf welcher Grundlage die Daten dorthin dürfen]

## Deine Rechte
Du kannst in deinem Konto deine Daten herunterladen und dein Konto löschen. Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Du kannst dich bei einer Datenschutzbehörde beschweren: [zuständige Behörde].
`;

const RULES_DE = `
Sei fünf Minuten vor Beginn da. {no_show_minutes} Minuten nach Beginn gilt deine Buchung als verpasst.
Bring ein Handtuch mit und trag rutschfeste Socken.
Wisch dein Gerät nach dem Kurs ab und räum es auf.
Handys bleiben aus oder lautlos. Fotos nur, wenn alle im Raum einverstanden sind.
Sag der Kursleitung vor dem Kurs Bescheid, wenn dich etwas einschränkt.
Hör auf deinen Körper und mach nur, was du dir zutraust.
Kinder sind nur in Kinderkursen dabei.
`;

const ACCESS_DE = `
## Erklärung zur Barrierefreiheit
{studio} möchte, dass alle diese Seiten nutzen können. Sie sind nach den Web Content Accessibility Guidelines (WCAG) 2.2, Stufe AA, gestaltet.

## Worum es geht
Auf diesen Seiten kannst du den Kursplan ansehen, Kurse buchen und absagen, Kurskarten und Mitgliedschaften kaufen, kündigen und widerrufen. Sie sind so gebaut, dass alles mit der Tastatur und mit einem Screenreader geht und Texte sich vergrößern lassen.

## Was noch nicht barrierefrei ist
[Was du kennst, und bis wann du es ändern willst]

## Rückmeldung
Du kommst irgendwo nicht weiter? Schreib an {email} oder ruf an: {phone}.

## Marktüberwachung
[Nur, wenn das Barrierefreiheitsstärkungsgesetz für dich gilt, also ab zehn Beschäftigten oder mit mehr als zwei Millionen Euro Jahresumsatz und Bilanzsumme]

Marktüberwachungsstelle der Länder für die Barrierefreiheit von Produkten und Dienstleistungen (MLBF), Carl-Miller-Straße 6, 39112 Magdeburg, kontakt@mlbf-barrierefrei.de
`;

const NOTICE_UK = `
## Who we are
{legal}
{address}

## Contact
E-mail: {email}
Phone: {phone}

## Company details
[Company number and place of registration, if you have one]
[VAT number, if you have one]
`;

const TERMS_UK = `
## 1. Who you deal with
Your contract for every membership, class pack and single class is with {legal}, {address}.

## 2. Prices
Our prices page says what each membership costs, any joining fee, the minimum term, the total for the minimum term, and where it is valid.

## 3. When a membership starts
If you ask for an early start when you join, your membership starts at once. If you don't, it starts on the fifteenth day after you join. The minimum term counts from the start.

## 4. How long it runs, and how to end it
After the minimum term your membership goes on until you end it. You can end it with the "Cancel a contract" link on every page, by e-mail or by letter. You don't need to sign in. We send you reminders before it renews, and tell you the last day once you cancel.

You can also end it early for a serious reason, such as a long illness, moving away or losing your job. We may ask you to show it, and never for a diagnosis.

## 5. Pauses
Your plan says whether and how often you can pause. Nothing is charged during a pause and no classes can be booked. A pause doesn't move the end of the minimum term. [Only if you set the plan otherwise: "The days paused are added to the minimum term."]

## 6. Booking and cancelling a class
You can cancel a class free of charge until {cancel_hours} hours before it starts. After that the class or its price isn't given back, unless somebody takes your place or you show that we lost nothing by it.

With a membership, a late cancellation or a missed class counts as a mark. {strikes_count} marks within {strikes_days} days stop new bookings for {strikes_block_days} days. Classes you have booked stay booked. If you had a serious reason, the mark doesn't count. We never ask for a diagnosis.

## 7. Flat fee for a late cancellation
[Only if you charge one. It must not be more than an empty place typically costs you.]

If you cancel a class booked with a membership less than {cancel_hours} hours before it starts, or do not come, we charge a flat fee of {fee_amount} for the lost place. We send you a payment link; we never charge your card on our own.

There is no fee if your place was filled again, or if you told us before the class that you were ill or had another serious reason. You may show that we lost nothing or much less; then you pay only that.

## 8. Children
A parent or guardian makes the contract for a child, books, pays and signs the house rules. A young person aged {consent_age} or over can have a sign-in of their own if their guardian wants it. They can book with it and buy nothing.

## 9. New prices
A new price applies to you only once you have agreed to it. If you don't answer, your price stays as it is.

## 10. Our liability
We are liable as the law provides. Nothing here limits our liability for death or personal injury caused by our negligence, for fraud, or for anything else the law does not let us limit.
`;

const WITHDRAWAL_UK = `
## Your right to cancel
You have the right to cancel a membership or a class pack bought online within 14 days without giving any reason. The period ends 14 days after the day the contract was made.

To cancel, tell us ({legal}, {address}, {phone}, {email}) with a clear statement, for example an e-mail or a letter. You can use "Withdraw from contract" on our pages, and we confirm by e-mail at once. You may use the model form, but you don't have to.

## What happens then
We give back all payments received from you, within 14 days after the day we are told, the way you paid.

If you asked us to begin during the 14 days, you pay a proportionate amount for what was supplied until you told us. If all classes of a pack were used by then, and you had agreed to this, the right has ended.

## After a free trial or a long renewal
From 1 January 2027 the law gives you another 14 days after a free trial becomes a paid membership, and after a renewal for twelve months or more. We write to you when such a period begins.

## A single class
A single class on a set date is a leisure service for that date, so this right doesn't apply to it (regulation 28(1)(h) of the Consumer Contracts Regulations 2013). You can still cancel it free of charge until the time shown when you book, and get the price back.
`;

const PRIVACY_UK = `
## Who is responsible
{legal}, {address}, {email}

## Your account
We keep your name, your e-mail address, your phone number if you give it, your language and your usual location, to sign you in and to write to you about your bookings. We need them for our contract with you.

## Bookings and payments
We keep which classes you book and attend, what you bought, and your payments. We need them for our contract with you. We never see your card: [payment service] handles it. We keep invoices and payment records for as long as the law requires, usually six years.

## Children
We keep a child's name and date of birth, given by their parent or guardian. Instructors see an age band only.

## Anything you choose to tell us about your health
We use it only with your explicit consent, so that the instructor can adapt exercises for you. Only the instructors of the classes you book and the studio owner can read it. You can withdraw your consent at any time in your account, and we then delete it at once; otherwise we delete it within 30 days after your membership ends.

## Ending a contract for a serious reason
If you upload something to show the reason, only the studio owner opens it. Please don't tell us a diagnosis: we don't need one. We delete the document once we have decided. We keep your request, the decision and its date for [six years after it], in case there is a dispute.

## Our team's notes
Our team writes down what matters for your classes, never anything about health. We have a legitimate interest in looking after you well. We delete these notes 30 days after your last membership or pack ends, or after your last class. If you only asked us something, we delete them after [period, for example six months].

## E-mails and texts
We write to you by e-mail about your classes and contracts. We send texts and offers only if you agree to them in your account, where you can change that at any time.

## Who receives your data
[Hosting, e-mail, text and payment services, and where each is based]

## Your rights
You can download your data and erase your account in your account. You can ask us for access, correction, erasure, restriction or portability, and object to how we use your data. You can complain to the Information Commissioner's Office.
`;

const RULES_EN = `
Be here five minutes before class. {no_show_minutes} minutes after the start your booking counts as missed.
Bring a towel and wear grip socks.
Wipe your equipment after class and put it away.
Phones are off or silent. Take photos only if everybody in the room agrees.
Tell the instructor before class if something limits you.
Listen to your body and only do what you feel able to do.
Children take part in children's classes only.
`;

const ACCESS_EN = `
## Accessibility
{studio} wants everybody to be able to use these pages. They are designed to meet the Web Content Accessibility Guidelines (WCAG) 2.2, level AA.

## What is not accessible yet
[What you know of, and by when you want to change it]

## Tell us
Are you stuck somewhere? Write to {email} or call {phone}.
`;

const NOTICE_US = `
## Who we are
{legal}
{address}

## Contact
E-mail: {email}
Phone: {phone}

## Registration
[Your health club registration number and the bond or security you hold, where your state asks for them]
`;

const TERMS_US = `
## 1. Who you deal with
Your contract for every membership, class pack and single class is with {legal}, {address}.

## 2. Prices and term
Our prices page says what each membership costs, any joining fee, the minimum term, the total for the minimum term, and where it is valid. [The longest term your state allows for a health club contract]

## 3. Your membership renews
Your membership renews at the price shown until you cancel it. You can cancel with the "Cancel a contract" link on every page, by e-mail to {email}, or by letter. You don't need to sign in. We remind you as your state's law requires.

## 4. Your right to cancel after joining
[Your state's own notice, in the words and the size of letters its law sets, with the number of days]

## 5. Ending it early
You or your estate may end the membership if you die, if a disability keeps you from using the studio, or if you move further away than your state's law says. We may ask you to show it, and never for a diagnosis. [Your state's other reasons]

## 6. Pauses
Your plan says whether and how often you can pause. Nothing is charged during a pause and no classes can be booked.

## 7. Booking and cancelling a class
You can cancel a class free of charge until {cancel_hours} hours before it starts. After that the class or its price isn't given back, unless somebody takes your place.

With a membership, a late cancellation or a missed class counts as a mark. {strikes_count} marks within {strikes_days} days stop new bookings for {strikes_block_days} days. If you had a serious reason, the mark doesn't count.

## 8. Flat fee for a late cancellation
[Only if you charge one.]

If you cancel a class booked with a membership less than {cancel_hours} hours before it starts, or do not come, we charge a flat fee of {fee_amount} for the lost place. We send you a payment link; we never charge your card on our own. There is no fee if your place was filled again, or if you told us before the class that you were ill or had another serious reason. You may show that we lost nothing or much less; then you pay only that.

## 9. Children
A parent or guardian makes the contract for a child, books, pays and signs the house rules.

## 10. Risk
Training and classes are physically demanding and carry risks, even with good instruction. [A waiver only where your state allows a studio to use one, in your lawyer's own words]
`;

const WITHDRAWAL_US = `
## Your right to cancel
[Your state's own right to cancel a new health club contract: the number of business days, how to give notice, and when the money is given back. In New York, California, Florida, Texas and other states the law sets the exact words and where they stand.]

To cancel, write to {email} or to {legal}, {address}. You don't have to give a reason.
`;

const PRIVACY_US = `
## Who we are
{legal}, {address}, {email}

## What we keep
Your name, your e-mail address, your phone number if you give it, your language and your usual location; which classes you book and attend; what you bought, and your payments. We never see your card: [payment service] handles it.

## Children
We keep a child's name and date of birth, given by their parent or guardian. Children have no sign-in of their own.

## Anything you choose to tell us about your health
We use it only if you agree, so that the instructor can adapt exercises for you. Only the instructors of the classes you book and the studio owner can read it. You can take it back at any time in your account, and we then delete it at once.

## Our team's notes
Our team writes down what matters for your classes, never anything about health. We delete these notes 30 days after your last membership or pack ends, or after your last class. If you only asked us something, we delete them after [period, for example six months].

## E-mails and texts
We write to you by e-mail about your classes. We send texts and offers only if you agree to them in your account. Reply STOP to end texts.

## Who receives your data
[Hosting, e-mail, text and payment services]. We don't sell your data.

## Your choices
You can download your data and erase your account in your account. [Your state's own privacy rights, where its law applies to you]
`;

const draft = (profile: DraftProfile, language: Draft["language"], bodies: Record<DraftKind, string>): Draft[] =>
  (Object.entries(bodies) as [DraftKind, string][]).map(([kind, body]) => ({ profile, kind, language, body: body.trim() }));

export const DRAFTS: readonly Draft[] = [
  ...draft("de", "de-DE", { legal_notice: NOTICE_DE, terms: TERMS_DE, withdrawal_info: WITHDRAWAL_DE, privacy: PRIVACY_DE, accessibility: ACCESS_DE, house_rules: RULES_DE }),
  ...draft("uk", "en-GB", { legal_notice: NOTICE_UK, terms: TERMS_UK, withdrawal_info: WITHDRAWAL_UK, privacy: PRIVACY_UK, accessibility: ACCESS_EN, house_rules: RULES_EN }),
  ...draft("us", "en-US", { legal_notice: NOTICE_US, terms: TERMS_US, withdrawal_info: WITHDRAWAL_US, privacy: PRIVACY_US, accessibility: ACCESS_EN, house_rules: RULES_EN }),
];
export const draftsFor = (profile: string): readonly Draft[] => DRAFTS.filter((d) => d.profile === profile);

/** The studio's own facts in their places; one it has not typed yet stays as a bracket to fill. */
export function filled(d: Draft, settings: Row, money: (amount: number) => string): string {
  const word = (column: string) => (settings[column] === null || settings[column] === undefined || String(settings[column]).trim() === "" ? null : String(settings[column]).trim());
  const fee = Number(settings["fee_amount"] ?? 0);
  const holes: Record<string, string | null> = {
    studio: word("studio_name"),
    legal: word("legal_name") ?? word("studio_name"),
    address: word("address"),
    email: word("email"),
    phone: word("phone"),
    fee_amount: fee > 0 ? money(fee) : null,
    ...Object.fromEntries(["cancel_hours", "strikes_count", "strikes_days", "strikes_block_days", "consent_age", "no_show_minutes"].map((c) => [c, word(c)])),
  };
  return d.body.replace(/\{([a-z_]+)\}/g, (_all, hole: string) => holes[hole] ?? `[${hole.replaceAll("_", " ")}]`);
}
