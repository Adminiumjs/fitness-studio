/** The English words, and the type of every key: what a page falls back to when a language has no word. */
import customer from "../../translations/customer/en-US.json" with { type: "json" };
import shared from "../../translations/shared/en-US.json" with { type: "json" };
import staff from "../../translations/staff/en-US.json" with { type: "json" };

export const EN = { ...shared, ...customer, ...staff } as const;
export type MessageKey = keyof typeof EN;
