/**
 * `manifest.json`, assembled from the modules beside this file: the tables and their rules, the pages, the roles and the
 * public doors. The file is checked in; `manifest-drift.test.ts` fails when it and the modules disagree.
 */
import { SAMPLE_FILE, samplePeople } from "../data/sample.ts";
import { POINTS_BLOCK } from "../legal/points.ts";
import { ADD_ONS } from "./add-ons.ts";
import { FEE_LET_GO } from "./automations.ts";
import { HEALTH } from "./health.ts";
import { ISSUES } from "./issues.ts";
import { untranslated } from "./labels.ts";
import { LOOK_UP, PUBLIC_KEYS } from "./look-up.ts";
import { MEMBERSHIPS, PAYMENTS } from "./memberships.ts";
import { NAV_GROUPS, pages } from "./pages.ts";
import { AUTOMATIONS, digestTemplate } from "./digest.ts";
import { emailTemplates } from "./emails.ts";
import { OUTBOX_WORD } from "./outbox.ts";
import { PEOPLE } from "./people.ts";
import { PUBLIC_ACCESS } from "./public.ts";
import { RECORD_CLASSES } from "./record-classes.ts";
import { ROLES } from "./roles.ts";
import { TABLES } from "./tables.ts";
import { TEXT_REPLIES, textTemplates } from "./texts.ts";

export const KEY = "fitness";
export const VERSION = "0.1.4";
/** The Adminium release that first reads everything below; the validator's pin moves with it. */
export const MIN_ADMINIUM = "0.4.14";

/** What a studio's own skin package is written for: `public/skin-contract.json`, served beside the member side's page. */
export const SKIN_CONTRACT = "1.1";

const LEGAL = {
  kinds: ["legal_notice", "privacy", "terms", "withdrawal_info", "accessibility"],
  whenEu: ["withdrawal_info"],
  eu: { table: "settings", column: "eu_on" },
  identity: { table: "settings", name: "studio_name", address: ["address"], email: "email", phone: "phone" },
};
const ENV = {
  VITE_ADMINIUM_API_BASE_URL: { required: false, example: "https://admin.example.com" },
  VITE_ADMINIUM_PUBLISHABLE_KEY: { required: false, example: "adm_pub_..." },
};

export function buildManifest(): Record<string, unknown> {
  return {
    kind: "app",
    manifestVersion: 1,
    key: KEY,
    name: "Fitness Studio",
    version: VERSION,
    publisher: { id: "adminium", name: "Adminium", url: "https://adminium.dev" },
    license: "MIT",
    description: {
      key: "mft.fitness.desc",
      fallback: "A class studio on your own database: a weekly timetable at one or several locations, bookings by membership, pack or single class, a waiting list, check-in at the door, and pay for instructors.",
    },
    categories: ["commerce", "operations"],
    compatibility: { minAdminiumVersion: MIN_ADMINIUM, engines: ["sqlite", "postgres", "mysql"] },
    capabilities: ["email-delivery"],
    frontends: [
      { side: "staff", kind: "spa", entry: "index.html", env: ENV, placement: "internal", instances: true, routes: { today: "/today" } },
      { side: "customer", kind: "spa", entry: "index.html", env: ENV, instances: true, routes: { timetable: "/", membership: "/membership", classes: "/classes" }, skin: { contract: SKIN_CONTRACT } },
    ],
    navGroups: NAV_GROUPS,
    addOns: ADD_ONS,
    requiredSchema: { prefixed: true, tables: TABLES },
    pages: pages(),
    roles: ROLES,
    people: PEOPLE,
    recordClasses: RECORD_CLASSES,
    publicKeys: PUBLIC_KEYS,
    publicAccess: PUBLIC_ACCESS,
    lookUp: LOOK_UP,
    health: HEALTH,
    payments: PAYMENTS,
    memberships: MEMBERSHIPS,
    issues: ISSUES,
    legal: LEGAL,
    points: POINTS_BLOCK,
    outbox: OUTBOX_WORD,
    emailTemplates: [...emailTemplates(), digestTemplate()],
    textTemplates: textTemplates(),
    textReplies: TEXT_REPLIES,
    automations: [...AUTOMATIONS, ...FEE_LET_GO],
    sampleData: { file: SAMPLE_FILE, people: samplePeople(), memberships: true },
  };
}

/** The manifest as it is released: every label in the eight languages. */
export function manifestText(): string {
  const text = `${JSON.stringify(buildManifest(), null, 2)}\n`;
  const missing = untranslated();
  if (missing.length > 0) throw new Error(`these labels have no translation in translations/manifest, so the manifest would show English in seven languages:\n  ${missing.join("\n  ")}`);
  return text;
}
/** The manifest while some words are still English only: to try a change, and never checked in. */
export const draftText = (): string => `${JSON.stringify(buildManifest(), null, 2)}\n`;
