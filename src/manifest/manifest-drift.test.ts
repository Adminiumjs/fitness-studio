/**
 * `manifest.json` is written from `src/manifest/`, and this keeps the two from drifting. Until the other seven languages
 * are in, the file is the English draft (`npm run manifest:draft`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { draftText } from "./build.ts";

describe("manifest.json is what src/manifest/ writes", () => {
  it("is byte for byte what the modules write: run `npm run manifest:draft` after changing them", () => {
    expect(readFileSync(join(import.meta.dirname, "..", "..", "manifest.json"), "utf8") === draftText()).toBe(true);
  });
});
