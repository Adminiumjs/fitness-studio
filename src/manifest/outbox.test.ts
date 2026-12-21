/** The receipt of a withdrawal sent with no sign-in: at once, to the address typed, repeating what was typed. */
import { receiptProducer, withdrawEntry } from "@adminiumjs/legal-kit/manifest";
import { expect, it } from "vitest";

import { buildManifest } from "./build.ts";
import { LOCALES } from "./labels.ts";
import { MAIL_KINDS } from "./mail-kinds.ts";

const manifest = buildManifest() as {
  outbox: { links: Record<string, string>; kinds: Record<string, string>; producers: Record<string, unknown>[] };
  emailTemplates: { key: string; locales: Record<string, { subject: string; blocks: unknown[] }> }[];
  publicAccess: Record<string, unknown>[];
};

it("is the legal kit's own entry and producer, over this app's table", () => {
  expect(manifest.publicAccess).toContainEqual(withdrawEntry({ table: "withdrawal_notices" }));
  expect(manifest.outbox.producers).toEqual([{ ...receiptProducer({ kind: "withdrawal_notice", table: "withdrawal_notices" }), link: "notice_id" }]);
});
it("names a kind the outbox holds and a template there is", () => {
  for (const [kind, key] of Object.entries(manifest.outbox.kinds)) {
    expect(Object.keys(MAIL_KINDS)).toContain(kind);
    expect(manifest.emailTemplates.map((t) => t.key)).toContain(key);
  }
});
it("says what was typed and when it came, in every language, with no link in it", () => {
  const { locales } = manifest.emailTemplates[0]!;
  expect(Object.keys(locales).sort()).toEqual([...LOCALES].sort());
  for (const [tag, letter] of Object.entries(locales)) {
    const all = JSON.stringify(letter);
    for (const hole of ["{{withdrawal.number}}", "{{withdrawal.order_ref}}", "{{withdrawal.received_at}}", "{{appName}}"]) expect(all, `${tag} ${hole}`).toContain(hole);
    expect(all, tag).not.toMatch(/https?:|_url/);
  }
  expect(JSON.stringify(locales["en-US"])).not.toMatch(/cancel/i);
});
