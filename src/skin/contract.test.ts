/**
 * The member side's skin contract, held: `public/skin-contract.json` says what the page's own code draws, the manifest names
 * it, a released one is never changed, and the example skin fits it.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { contractProblems, parseContract, screenKindOf, type SkinContract } from "@adminiumjs/skin-kit";
import { assertAdditive, checkSkin, contractConformance } from "@adminiumjs/skin-kit/testing";
import { describe, expect, it } from "vitest";

import { ICONS } from "../components/icons.ts";
import { buildManifest, SKIN_CONTRACT } from "../manifest/build.ts";
import { SURFACE_NAV, SURFACE_PARAMS, type MemberView } from "../surface-nav.ts";
import { WORDS } from "./kit.tsx";
import { FREE_VIEWS, HOST_IDS, REQUIRED_HOSTS, RULES_SLOTS, SLOT_HOSTS, SLOT_IDS, SLOT_PROPS } from "./props.ts";
import { hrefOfRoute, ROUTE_IDS } from "./routes.ts";

const root = join(import.meta.dirname, "..", "..");
const read = <T,>(path: string): T => JSON.parse(readFileSync(join(root, path), "utf8")) as T;
const contract = read<SkinContract>("public/skin-contract.json");
const VIEWS = [...new Set([...SURFACE_NAV, ...SURFACE_PARAMS].filter((e) => e.side === "customer").map((e) => e.view as MemberView))];
const LOOKS = ["tempo", "soft", "poster"];

describe("the skin contract", () => {
  it("is one the kit reads, for this app", () => {
    expect(contractProblems(contract)).toEqual([]);
    expect(parseContract(contract)).toMatchObject({ app: "fitness", contract: SKIN_CONTRACT, kit: "1.3" });
  });
  it("names what the page's own code draws", () => {
    expect(
      contractConformance(contract, {
        slots: SLOT_IDS, hosts: HOST_IDS, slotHosts: SLOT_HOSTS as Record<string, readonly string[]>, rulesSlots: RULES_SLOTS, routes: ROUTE_IDS, icons: Object.keys(ICONS),
        words: Object.fromEntries(SLOT_IDS.map((id) => [id, Object.keys(WORDS[id]((key) => key))])), views: VIEWS, free: FREE_VIEWS,
      }),
    ).toEqual([]);
    for (const id of SLOT_IDS) expect(Object.keys(contract.slots[id]!.props).sort(), id).toEqual([...SLOT_PROPS[id]].sort());
    expect(contract.slots["header"]!.requiredHosts).toEqual(REQUIRED_HOSTS);
    expect(contract.looks?.map((l) => l.id)).toEqual(LOOKS);
  });
  it("leaves every screen but four the page's own, and one it was never told of too", () => {
    expect([...contract.screens.rules, ...FREE_VIEWS].sort()).toEqual([...VIEWS].sort());
    for (const view of ["join", "cancel", "withdraw", "legal", "pass", "a-screen-of-next-year"]) expect(screenKindOf(contract, view, FREE_VIEWS), view).toBe("rules");
  });
  it("opens a page of the studio's for every route, and none for another", () => {
    for (const route of ROUTE_IDS) expect(hrefOfRoute(route), route).toMatch(/^\//);
    for (const bad of ["toString", "https://elsewhere.example", "class-types/1", ""]) expect(hrefOfRoute(bad), bad).toBeNull();
  });
  it("keeps the legal links and the page's content from every slot", () => {
    expect(contract.guards).toEqual(["[data-kit-band]", "main#main"]);
    expect(Object.keys(contract.slots)).not.toContain("legal");
  });
  it("is released as it is, and only grows within a major", () => {
    expect(read(`skin-contracts/${contract.contract}.json`)).toEqual(contract);
    for (const file of readdirSync(join(root, "skin-contracts"))) expect(() => assertAdditive(read<SkinContract>(join("skin-contracts", file)), contract), file).not.toThrow();
  });
  it("is the one the manifest says the member side speaks", () => {
    const sides = (buildManifest() as { frontends: { side: string; skin?: unknown }[] }).frontends;
    expect(sides.map((s) => [s.side, s.skin])).toEqual([["staff", undefined], ["customer", { contract: SKIN_CONTRACT }]]);
  });
});

describe("the example skin", () => {
  const files = read<{ addOn: { skin: { assets: string[] } } }>("skins/harbour/manifest.json").addOn.skin.assets;
  type Skin = { slots: Record<string, { c: unknown[] }>; of: unknown };
  const harbour = () => read<Skin>("skins/harbour/skin.json");
  it("fits", () => {
    expect(checkSkin(contract, harbour(), files).problems).toEqual([]);
  });
  const refused: [string, (s: Skin) => void][] = [
    ["a link that runs a script", (s) => s.slots["footer"]!.c.push({ t: "link", to: "javascript:alert(1)", text: "{emailText}" })],
    ["a link to another site", (s) => s.slots["footer"]!.c.push({ t: "link", to: "//evil.example/x", text: "{emailText}" })],
    ["a field to type in", (s) => s.slots["header"]!.c.push({ t: "input", name: "card" })],
    ["the legal links", (s) => { s.slots["legal"] = { c: [] }; }],
    ["something the slot is not given", (s) => s.slots["footer"]!.c.push({ t: "text", text: "{members}" })],
    ["a header with no way to one's account", (s) => { s.slots["header"] = { t: "stack", c: HOST_IDS.filter((h) => h !== "account").map((name) => ({ t: "host", name })) } as never; }],
    ["another major", (s) => { s.of = { app: "fitness", contract: "2.0" }; }],
  ];
  it.each(refused)("is refused with %s", (_name, change) => {
    const skin = harbour();
    change(skin);
    expect(checkSkin(contract, skin, files).ok).toBe(false);
  });
});
