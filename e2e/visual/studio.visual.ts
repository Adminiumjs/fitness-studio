/**
 * THE STUDIO'S PAGES, DRAWN IN A REAL BROWSER: a picture and an axe sweep for each line of `STATES`. The unit tests draw no
 * colour and no size; here a moved box, a changed colour or a contrast that slipped shows.
 *
 * It opens the sample build with no Adminium anywhere: the made-up studio has a clock of its own, so nothing here depends
 * on the day it runs. A change that is meant to show brings its new pictures in the same commit.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

interface Look { theme: "light" | "dark"; width: 390 | 768 | 1280; lang: "en-US" | "de-DE" | "ar-EG" }
const at = (width: Look["width"], theme: Look["theme"] = "light", lang: Look["lang"] = "en-US"): Look => ({ width, theme, lang });
const WIDE = at(1280);
const DARK = at(1280, "dark");
const PHONE = at(390);
const PHONE_AR = at(390, "light", "ar-EG");

/** Name, address, how it is looked at, and what is pressed first (a control's name). */
type State = [name: string, path: string, look: Look, press?: RegExp];
const STATES: State[] = [
  // ── the member side ──
  ["timetable", "", WIDE],
  ["timetable-dark", "", DARK],
  ["timetable-phone", "", PHONE],
  ["timetable-phone-ar", "", PHONE_AR],
  ["timetable-member", "?as=lena", WIDE],
  ["class-types", "class-types", WIDE],
  ["prices", "prices", WIDE],
  ["prices-phone-de", "prices", at(390, "light", "de-DE")],
  ["sign-in-phone", "sign-in", PHONE],
  ["classes", "classes?as=lena", WIDE],
  ["pass-phone", "pass?as=svenja-paulsen&now=2026-10-15T17:05", PHONE],
  ["membership", "membership?as=daniel", WIDE],
  ["account", "account?as=lena", WIDE],
  ["account-phone-dark", "account?as=lena", at(390, "dark")],
  ["family", "account/family?as=jana", WIDE],
  ["cancel-phone-de", "cancel", at(390, "light", "de-DE")],
  ["cancel", "cancel", WIDE],
  ["withdraw", "withdraw", WIDE],
  ["privacy", "legal/privacy", WIDE],
  // ── the two other looks, and a studio's own ──
  ["soft-timetable", "?look=soft", WIDE],
  ["soft-timetable-dark-phone", "?look=soft", at(390, "dark")],
  ["soft-pass-phone", "pass?as=svenja-paulsen&now=2026-10-15T17:05&look=soft", PHONE],
  ["poster-timetable", "?look=poster", WIDE],
  ["poster-timetable-dark-phone", "?look=poster", at(390, "dark")],
  ["poster-pass-phone", "pass?as=svenja-paulsen&now=2026-10-15T17:05&look=poster", PHONE],
  ["skin-timetable", "?wear=/_skin/harbour/", WIDE],
  ["skin-timetable-dark", "?wear=/_skin/harbour/", DARK],
  ["skin-timetable-phone", "?wear=/_skin/harbour/&as=lena", PHONE],
  ["skin-cancel", "cancel?wear=/_skin/harbour/", WIDE],
  // ── the staff side ──
  ["staff-today", "today?side=staff&as=mia", WIDE],
  ["staff-today-dark", "today?side=staff&as=mia", DARK],
  ["staff-classes", "sessions?side=staff&as=mia", WIDE],
  ["staff-timetable", "timetable?side=staff&as=jonas", WIDE],
  ["staff-members", "members?side=staff&as=mia", WIDE],
  ["staff-reports", "reports?side=staff&as=katrin", WIDE],
  ["staff-pack", "prices?side=staff&as=katrin", WIDE, /Add a pack/],
  ["staff-set-up-prices", "set-up/3?side=staff&as=katrin", WIDE],
  ["staff-settings-tablet", "settings?side=staff&as=katrin", at(768)],
  ["staff-tablet-door", "check-in?side=staff&as=kiosk-o", at(768)],
  ["staff-my-classes-phone", "my-sessions?side=staff&as=anna", PHONE],
];

const SKIN = join(import.meta.dirname, "..", "..", "skins", "harbour");
const TYPES: Record<string, string> = { json: "application/json", css: "text/css" };

async function open(page: Page, path: string, look: Look): Promise<void> {
  await page.setViewportSize({ width: look.width, height: look.width === 390 ? 844 : 900 });
  await page.emulateMedia({ colorScheme: look.theme, reducedMotion: "reduce" });
  await page.addInitScript((lang) => localStorage.setItem("fitness-language", lang), look.lang);
  await page.route((url) => url.pathname.startsWith("/_skin/harbour/"), (route) => {
    const file = new URL(route.request().url()).pathname.replace("/_skin/harbour/", "");
    return route.fulfill({ body: readFileSync(join(SKIN, file)), contentType: TYPES[file.split(".").at(-1)!] ?? "text/plain" });
  });
  await page.goto(`./${path}`);
  await expect(page.locator(".fs main, .fs [data-side]").first()).toBeVisible();
  await expect(page.locator(".spin")).toHaveCount(0);
  await expect(page.locator(".fs").first()).toHaveAttribute("dir", look.lang === "ar-EG" ? "rtl" : "ltr");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
}

for (const [name, path, look, press] of STATES) {
  test(name, async ({ page }) => {
    const wrong: string[] = [];
    page.on("pageerror", (e) => wrong.push(String(e)));
    await open(page, path, look);
    if (press !== undefined) await page.getByRole("button", { name: press }).first().click();
    if (path.includes("wear=")) {
      // Worn, with the page's own menu and legal links whole.
      await expect(page.locator("html")).toHaveAttribute("data-kit-skin", "local-harbour-skin");
      await expect(page.locator('[data-kit-slot="header"]')).toBeVisible();
      await expect(page.locator("[data-kit-band] [data-cancel-link]")).toBeVisible();
      expect(await page.locator("[data-kit-slot] [data-kit-band], [data-kit-slot] main").count()).toBe(0);
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(wide, "scrolls sideways").toBeLessThanOrEqual(0);
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
    // As tall as the page is, so that no control is half under the bar at a phone's foot when its size is measured.
    await page.setViewportSize({ width: look.width, height: Math.max(844, await page.evaluate(() => document.documentElement.scrollHeight)) });
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
    expect(wrong).toEqual([]);
  });
}
