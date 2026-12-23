/**
 * `manifest.json` is written from `src/manifest/`, and this keeps the two from drifting, with every label in the eight
 * languages: one with no words in `translations/manifest/` stops the write.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { validateManifest } from "@adminiumjs/manifest";
import { describe, expect, it } from "vitest";

import { buildManifest, manifestText } from "./build.ts";

describe("manifest.json is what src/manifest/ writes", () => {
  it("carries the package's version", () => {
    expect(buildManifest().version).toBe((JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as { version: string }).version);
  });

  it("is byte for byte what the modules write: run `npm run manifest` after changing them", () => {
    expect(readFileSync(join(import.meta.dirname, "..", "..", "manifest.json"), "utf8") === manifestText()).toBe(true);
  });
  it("is taken by Adminium's own validator", () => {
    const checked = validateManifest(buildManifest()) as { ok: boolean; issues?: { path: string; message: string }[] };
    expect(checked.issues ?? []).toEqual([]);
    expect(checked.ok).toBe(true);
  });
});
