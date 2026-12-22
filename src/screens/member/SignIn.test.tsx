// @vitest-environment happy-dom
/** Signing in, the age question, and the way back to what one came for. */
import { afterEach, describe, expect, it } from "vitest";

import { app } from "../../state/app.ts";
import { clean, control, field, has, openMember, press, textOf, type } from "../../testing/render.tsx";

afterEach(clean);
const main = (page: HTMLElement) => page.querySelector<HTMLElement>("main")!;
async function toCode(page: HTMLElement, email: string) {
  await type(field(page, "E-mail"), email);
  await press(control(page, "Send code"));
  expect(textOf(main(page))).toContain(`To ${email[0]!}…@example.com.`);
  await press(control(page, "Type the code"));
}

describe("a member", () => {
  it("types an address, then the code, and is back where they were, on the class they wanted", async () => {
    const { page } = await openMember("timetable");
    app.set({ after: { view: "timetable", rest: null, sheet: "s1017-1000-ref" }, view: "signin" });
    await press(main(page));
    await toCode(page, "lena.koch@example.com");
    expect(field(page, /^Keep me signed in on this device/).checked).toBe(false);
    await type(field(page, "Code"), "482 917");
    await press(control(main(page), "Sign in"));
    expect(app.get().me?.name).toBe("Lena Koch");
    expect(app.get()).toMatchObject({ view: "timetable", sheet: "s1017-1000-ref", after: null });
  });
  it("a wrong code says so and how many tries are left; a half one is caught before it is sent", async () => {
    const { page } = await openMember("signin");
    await toCode(page, "lena.koch@example.com");
    await type(field(page, "Code"), "12");
    await press(control(main(page), "Sign in"));
    expect(textOf(main(page).querySelector('[role="alert"]'))).toBe("The code has six digits.");
    await type(field(page, "Code"), "000000");
    await press(control(main(page), "Sign in"));
    expect(textOf(main(page).querySelector('[role="alert"]'))).toBe("That code isn't right. Tries left: 4.");
    expect(app.get().me).toBeNull();
  });
  it("an address that is none is caught", async () => {
    const { page } = await openMember("signin");
    await type(field(page, "E-mail"), "lena");
    await press(control(page, "Send code"));
    expect(textOf(main(page).querySelector('[role="alert"]'))).toContain("name@example.com");
  });
  it("a used link leads back to asking for a new one", async () => {
    const { page } = await openMember("signin", { prepare: () => undefined });
    app.set({ link: "used" });
    await press(main(page));
    expect(textOf(main(page))).toContain("That code or link has expired. Ask for a new one.");
  });
});

describe("somebody new", () => {
  it("is asked their age once; old enough, they are in", async () => {
    const { page } = await openMember("signin");
    await toCode(page, "new.person@example.com");
    await type(field(page, "Code"), "123456");
    await press(control(main(page), "Sign in"));
    expect(textOf(main(page))).toContain("aged 16 and over");
    await press(control(main(page), "Continue"));
    expect(textOf(main(page))).toContain("Choose one of the two.");
    await press(field(page, "I am 16 or older"));
    await press(control(main(page), "Continue"));
    expect(app.get().view).toBe("timetable");
    expect(app.get().me).not.toBeNull();
  });
  it("is at home where their timetable opens, so a front desk finds them", async () => {
    const { page, world } = await openMember("signin");
    app.set({ place: "L2" });
    await toCode(page, "new.person@example.com");
    await type(field(page, "Code"), "123456");
    await press(control(main(page), "Sign in"));
    await press(field(page, "I am 16 or older"));
    await press(control(main(page), "Continue"));
    expect(app.get().me?.homeLocationId).toBe("L2");
    expect([...world.people.values()].find((p) => p.email === "new.person@example.com")?.home).toBe("L2");
  });
  it("too young: nobody is signed in and nothing of theirs is kept", async () => {
    const { page, world } = await openMember("signin");
    const before = world.people.size;
    await toCode(page, "too.young@example.com");
    await type(field(page, "Code"), "123456");
    await press(control(main(page), "Sign in"));
    await press(field(page, "I am under 16"));
    await press(control(main(page), "Continue"));
    expect(textOf(main(page))).toContain("Ask a parent or guardian to add you from their account");
    expect(app.get().me).toBeNull();
    expect(world.people.size).toBe(before);
    expect(has(page, "Back to the timetable")).toBe(true);
  });
});

it("signing out everywhere leaves nothing of theirs on the page", async () => {
  const { page } = await openMember("classes", { as: "lena" });
  await press(control(page, "Account: Lena Koch"));
  await press(control(page, "Sign out everywhere"));
  expect(app.get()).toMatchObject({ me: null, mine: { bookings: [], waiting: [] }, view: "timetable" });
  expect(textOf(page)).not.toContain("Lena");
});

it("signing in again for a fresh code has the address there already", async () => {
  const { page } = await openMember("signin", { as: "jana" });
  expect(field(page, "E-mail").value).toMatch(/@/);
});
