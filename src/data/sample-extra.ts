/**
 * What the sample studio has and the app's own tables don't hold yet, or hold at Adminium: a membership that starts on
 * day 15, the payment service of each membership, a price that waits for a yes, a purchase the desk prepared, a request
 * for a serious reason. Made up like the rest of the studio; no health answer is ever among it.
 */
export const EXTRA = {
  /** The first day of memberships that did not start when they were made. */
  starts: { m007: "2026-10-27" } as Record<string, string>,
  mandates: {
    m012: { ref: "MD-THFBLFTT", nextDebit: "2026-11-02" },
    m023: { ref: "MD-Q795V6XZ", nextDebit: null },
    m085: { ref: "MD-UGZPVURL", nextDebit: null },
  } as Record<string, { ref: string; nextDebit: string | null }>,
  cancelledAt: { m011: "2026-10-01 19:48" } as Record<string, string>,
  priceOffers: { m014: { to: 9500, on: "2026-12-01", askedAt: "2026-09-28 10:00" } } as Record<string, { to: number; on: string; askedAt: string }>,
  teenLogins: { lotta: { invitedAt: "2026-10-09 18:40", since: "2026-10-10 11:02" } } as Record<string, { invitedAt: string; since: string }>,
  links: { "pl-five": { person: "tim", pack: "five-classes", at: "2026-10-15 11:05" } } as Record<string, { person: string; pack: string; at: string }>,
  requests: {
    "REQ-0007": { person: "peter", membership: "m010", receivedAt: "2026-10-12 08:14", until: "2026-11-11 08:14", file: { name: "certificate.pdf", at: "2026-10-13 10:22" }, decided: false },
  } as Record<string, { person: string; membership: string; receivedAt: string; until: string; file: { name: string; at: string } | null; decided: boolean }>,
};
