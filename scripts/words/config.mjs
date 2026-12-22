/**
 * This app's words, for `adminium-app words` (`npm run words`): it keeps `translations/` in the shape Adminium reads, so
 * that an owner can change a word there. Adminium serves the member side `customer` and `shared`, and the staff side
 * `staff` and `shared`. So each word is filed by the files that say it, and a word both sides say is `shared`.
 *
 * Which files are a side's is read from the imports, from each side's first files on: a part that a screen of the other
 * side begins to use takes its words to `shared` at the next run.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const reached = (entries) => {
  const seen = new Set();
  const walk = (file) => {
    const path = relative(ROOT, file);
    if (seen.has(path) || !/\.tsx?$/.test(file) || !existsSync(file)) return;
    seen.add(path);
    for (const [, to] of readFileSync(file, "utf8").matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]+)"/g)) walk(join(dirname(file), to));
  };
  for (const entry of entries) walk(join(ROOT, entry));
  return seen;
};
const member = reached(["src/app/MemberApp.tsx", "src/data/live.ts", "src/skin/kit.tsx"]);
const staff = reached(["src/app/StaffApp.tsx", "src/staff/live.ts", "src/staff/enter.ts"]);

export default {
  plural: "pipe",
  scan: { root: "src", skip: ["src/contract", "src/demo", "src/dev", "src/manifest", "src/testing"] },
  sides: { customer: [...member].filter((file) => !staff.has(file)), staff: [...staff].filter((file) => !member.has(file)) },
  /**
   * Nobody changes these on a server. The buttons and links whose words the law gives (to buy, to cancel, to withdraw);
   * the sentences beside a box that an e-mail repeats as they were ticked; and what somebody agreed to about their health
   * and about texts. A first run writes the list into `index.json`; after that the folder's own list stands.
   */
  locked: ["join.do", "join.doBuy", "book.singleDo", "claim.takePay", "legal.cancel", "leave.title", "leave.do", "withdraw.title", "back.do", "early.ask", "early.askPack", "account.texts", "health.consent", "health.consentChild"],
};
