/** The drafts of the legal texts: what each country's owner starts from, and what none of them may say. */
import { parse } from "@adminiumjs/legal-kit";
import { describe, expect, it } from "vitest";

import { DRAFTS, draftsFor, filled } from "./drafts.ts";

const SETTINGS = { studio_name: "Hafenlicht Studio", legal_name: "Hafenlicht Studio GmbH", address: "Musterweg 1, 22765 Hamburg", email: "hallo@studio.example", phone: "+49 40 000000", cancel_hours: 12, strikes_count: 3, strikes_days: 30, strikes_block_days: 7, consent_age: 16, no_show_minutes: 10, fee_amount: 10 };
const money = (n: number) => `€${n.toFixed(2)}`;

describe("the drafts", () => {
  it("cover every text Adminium asks for and the house rules, in each of the three countries", () => {
    for (const profile of ["de", "uk", "us"]) expect(draftsFor(profile).map((d) => d.kind).sort(), profile).toEqual(["accessibility", "house_rules", "legal_notice", "privacy", "terms", "withdrawal_info"]);
    expect(draftsFor("other")).toEqual([]);
  });
  it("are read by the legal pages' own reader, with no mark left over", () => {
    for (const d of DRAFTS) {
      const text = filled(d, SETTINGS, money);
      expect(text, `${d.profile} ${d.kind}`).not.toMatch(/[{}]/);
      if (d.kind !== "house_rules") expect(parse(text).filter((b) => b.kind === "heading").length, `${d.profile} ${d.kind}`).toBeGreaterThan(0);
      expect(text, `${d.profile} ${d.kind}`).not.toContain("—");
    }
  });
  it("leave a bracket where the studio has not said who it is, and never make a fact up", () => {
    const text = filled(draftsFor("de").find((d) => d.kind === "legal_notice")!, {}, money);
    expect(text).toContain("[legal]");
    expect(filled(draftsFor("de").find((d) => d.kind === "terms")!, { ...SETTINGS, fee_amount: 0 }, money)).toContain("[fee amount]");
  });
  it("exclude no liability for injury, ask nobody to say they are healthy, and know no penalty", () => {
    for (const d of DRAFTS) expect(d.body, `${d.profile} ${d.kind}`).not.toMatch(/haftet nicht|keine Haftung|not liable|no liability|I waive|release us|bestätige, gesund|confirm (that )?I am healthy|Strafe|penalt/i);
  });
  it("say du in German, but for the law's own withdrawal text", () => {
    for (const d of draftsFor("de").filter((x) => x.kind !== "withdrawal_info")) expect(d.body, d.kind).not.toMatch(/\b(Ihnen|Ihre[mnrs]?|Ihr)\b/);
  });
  it("keep the law's model for the withdrawal information word for word, and say what is ours under a heading of its own", () => {
    const [model, ours] = draftsFor("de").find((d) => d.kind === "withdrawal_info")!.body.split("## Wann das Widerrufsrecht erlischt oder nicht besteht");
    // Anlage 1 zu Artikel 246a § 1 Absatz 2 Satz 2 EGBGB, as it stands since 19 June 2026, for a service.
    for (const words of [
      "Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.",
      "Wenn Sie diese Online-Funktion nutzen, übermitteln wir Ihnen auf einem dauerhaften Datenträger (z. B. durch eine E-Mail) unverzüglich eine Eingangsbestätigung mit Informationen zum Inhalt der Widerrufserklärung sowie dem Datum und der Uhrzeit ihres Eingangs.",
      "einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen",
      "Haben Sie verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen soll, so haben Sie uns einen angemessenen Betrag zu zahlen",
    ]) expect(model).toContain(words);
    expect(ours).toContain("Für eine Einzelstunde an einem festen Termin besteht kein Widerrufsrecht");
  });
});
