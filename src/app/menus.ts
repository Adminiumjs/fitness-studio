/** What the member side's menu holds, for a visitor, a member, and a young person who books and never buys. */
import type { IconName } from "../components/icons.ts";
import type { MessageKey } from "../i18n/en.ts";
import type { MemberView } from "../surface-nav.ts";

export interface MenuItem {
  view: MemberView;
  label: MessageKey;
  icon: IconName;
}
const TIMETABLE: MenuItem = { view: "timetable", label: "nav.timetable", icon: "calendar-days" };
export const VISITOR_MENU: readonly MenuItem[] = [TIMETABLE, { view: "types", label: "nav.types", icon: "layout-grid" }, { view: "prices", label: "nav.prices", icon: "tag" }];
export const MEMBER_MENU: readonly MenuItem[] = [
  TIMETABLE,
  { view: "classes", label: "nav.classes", icon: "list-checks" },
  { view: "pass", label: "nav.pass", icon: "qr-code" },
  { view: "membership", label: "nav.membership", icon: "repeat" },
  { view: "account", label: "nav.account", icon: "user-round" },
];

/** The menu item each screen lights up; none for a page of its own (signing in, the legal pages). */
export const ACTIVE: Record<MemberView, { member: MemberView | null; visitor: MemberView | null }> = {
  timetable: { member: "timetable", visitor: "timetable" },
  types: { member: "timetable", visitor: "types" },
  type: { member: "timetable", visitor: "types" },
  prices: { member: "membership", visitor: "prices" },
  signin: { member: null, visitor: null },
  classes: { member: "classes", visitor: null },
  claim: { member: "classes", visitor: null },
  pass: { member: "pass", visitor: null },
  membership: { member: "membership", visitor: null },
  join: { member: "membership", visitor: "prices" },
  withdraw: { member: "membership", visitor: null },
  account: { member: "account", visitor: null },
  family: { member: "account", visitor: null },
  cancel: { member: null, visitor: null },
  proof: { member: null, visitor: null },
  legal: { member: null, visitor: null },
  help: { member: null, visitor: null },
};
/** The pages drawn with the studio's name and the language alone: nothing on them may lead away from what they are for. */
export const PLAIN: ReadonlySet<MemberView> = new Set(["cancel", "proof"]);
