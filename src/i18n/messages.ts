/**
 * Every word in every language, for the build (Adminium's sidebar labels) and the tests. A page never imports this file:
 * it loads the one language it speaks (`load.ts`).
 *
 * The words the app's own pages use, from `translations/<part>/<language>.json`: `member` (the studio's pages), `staff`
 * (the staff screens) and `shared` (both), each key in one part only, in the eight languages. A word is changed in the
 * folder, never here; `words.test.ts` holds every language to the English's keys and holes.
 */
import memberAr from "../../translations/member/ar-EG.json" with { type: "json" };
import memberCs from "../../translations/member/cs-CZ.json" with { type: "json" };
import memberDa from "../../translations/member/da-DK.json" with { type: "json" };
import memberDe from "../../translations/member/de-DE.json" with { type: "json" };
import memberEn from "../../translations/member/en-US.json" with { type: "json" };
import memberFr from "../../translations/member/fr-FR.json" with { type: "json" };
import memberZhCn from "../../translations/member/zh-CN.json" with { type: "json" };
import memberZhTw from "../../translations/member/zh-TW.json" with { type: "json" };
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
export type Part = "shared" | "member" | "staff";

/** Each part in each language. */
export const PARTS: Record<string, Record<Part, Words>> = {
  "en-US": { shared: sharedEn, member: memberEn, staff: staffEn },
  "ar-EG": { shared: sharedAr, member: memberAr, staff: staffAr },
  "cs-CZ": { shared: sharedCs, member: memberCs, staff: staffCs },
  "da-DK": { shared: sharedDa, member: memberDa, staff: staffDa },
  "de-DE": { shared: sharedDe, member: memberDe, staff: staffDe },
  "fr-FR": { shared: sharedFr, member: memberFr, staff: staffFr },
  "zh-CN": { shared: sharedZhCn, member: memberZhCn, staff: staffZhCn },
  "zh-TW": { shared: sharedZhTw, member: memberZhTw, staff: staffZhTw },
};

/** Every language's words, flattened: what the page looks a key up in. */
export const MESSAGES: Record<string, Words> = Object.fromEntries(Object.entries(PARTS).map(([tag, p]) => [tag, { ...p.shared, ...p.member, ...p.staff }]));
