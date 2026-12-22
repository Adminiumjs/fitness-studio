/**
 * Every word in every language, for the build (Adminium's sidebar labels) and the tests. A page never imports this file:
 * it loads the one language it speaks (`load.ts`).
 *
 * The words the app's own pages use, from `translations/<part>/<language>.json`: `customer` (the studio's own pages), `staff`
 * (the staff screens) and `shared` (both), each key in one part only, in the eight languages. A word is changed in the
 * folder, never here; `words.test.ts` holds every language to the English's keys and holes.
 */
import customerAr from "../../translations/customer/ar-EG.json" with { type: "json" };
import customerCs from "../../translations/customer/cs-CZ.json" with { type: "json" };
import customerDa from "../../translations/customer/da-DK.json" with { type: "json" };
import customerDe from "../../translations/customer/de-DE.json" with { type: "json" };
import customerEn from "../../translations/customer/en-US.json" with { type: "json" };
import customerFr from "../../translations/customer/fr-FR.json" with { type: "json" };
import customerZhCn from "../../translations/customer/zh-CN.json" with { type: "json" };
import customerZhTw from "../../translations/customer/zh-TW.json" with { type: "json" };
import sharedAr from "../../translations/shared/ar-EG.json" with { type: "json" };
import sharedCs from "../../translations/shared/cs-CZ.json" with { type: "json" };
import sharedDa from "../../translations/shared/da-DK.json" with { type: "json" };
import sharedDe from "../../translations/shared/de-DE.json" with { type: "json" };
import sharedEn from "../../translations/shared/en-US.json" with { type: "json" };
import sharedFr from "../../translations/shared/fr-FR.json" with { type: "json" };
import sharedZhCn from "../../translations/shared/zh-CN.json" with { type: "json" };
import sharedZhTw from "../../translations/shared/zh-TW.json" with { type: "json" };
import staffAr from "../../translations/staff/ar-EG.json" with { type: "json" };
import staffCs from "../../translations/staff/cs-CZ.json" with { type: "json" };
import staffDa from "../../translations/staff/da-DK.json" with { type: "json" };
import staffDe from "../../translations/staff/de-DE.json" with { type: "json" };
import staffEn from "../../translations/staff/en-US.json" with { type: "json" };
import staffFr from "../../translations/staff/fr-FR.json" with { type: "json" };
import staffZhCn from "../../translations/staff/zh-CN.json" with { type: "json" };
import staffZhTw from "../../translations/staff/zh-TW.json" with { type: "json" };

type Words = Record<string, string>;
export type Part = "shared" | "customer" | "staff";

/** Each part in each language. */
export const PARTS: Record<string, Record<Part, Words>> = {
  "en-US": { shared: sharedEn, customer: customerEn, staff: staffEn },
  "ar-EG": { shared: sharedAr, customer: customerAr, staff: staffAr },
  "cs-CZ": { shared: sharedCs, customer: customerCs, staff: staffCs },
  "da-DK": { shared: sharedDa, customer: customerDa, staff: staffDa },
  "de-DE": { shared: sharedDe, customer: customerDe, staff: staffDe },
  "fr-FR": { shared: sharedFr, customer: customerFr, staff: staffFr },
  "zh-CN": { shared: sharedZhCn, customer: customerZhCn, staff: staffZhCn },
  "zh-TW": { shared: sharedZhTw, customer: customerZhTw, staff: staffZhTw },
};

/** Every language's words, flattened: what the page looks a key up in. */
export const MESSAGES: Record<string, Words> = Object.fromEntries(Object.entries(PARTS).map(([tag, p]) => [tag, { ...p.shared, ...p.customer, ...p.staff }]));
