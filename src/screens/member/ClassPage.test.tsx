// @vitest-environment happy-dom
/** A class's page: what it is, who teaches it, when it is next, where, and what it costs to come. */
import { afterEach, expect, it } from "vitest";

import { app } from "../../state/app.ts";
import { clean, control, openMember, press, textOf } from "../../testing/render.tsx";

afterEach(clean);

it("a visitor reads what it is, what to bring, who teaches it and the next six times", async () => {
  const { page } = await openMember("type", { rest: "reformer-flow" });
  const text = textOf(page.querySelector("main"));
  for (const words of ["A flowing full-body class on the reformer", "Grip socks; water.", "Anna Petersen", "Ole Jensen", "At Ottensen only.", "Drop-in €34.00", "Intro offer: Three for €39, €39.00.", "Sold by Hafenlicht Studio. Prices include 19% VAT.", "S-Bahn Altona, then 6 minutes on foot"]) expect(text).toContain(words);
  const rows = [...page.querySelectorAll(".next-row")].map(textOf);
  expect(rows.length).toBe(6);
  expect(rows[0]).toContain("Thu 15 Oct, 18:00");
  expect(rows[4]).toContain("Opens Sun 18 Oct, 12:00");
});
it("a class at both locations names each, and shows where both are", async () => {
  const text = textOf((await openMember("type", { rest: "vinyasa" })).page.querySelector("main"));
  expect(text).not.toContain("only.");
  expect(text).toContain("Bahrenfelder Str. 1");
  expect(text).toContain("Mühlenkamp 1");
});
it("a teenager whose guardian pays sees no price", async () => {
  expect(textOf((await openMember("type", { as: "lotta", rest: "vinyasa" })).page.querySelector("main"))).not.toMatch(/€/);
});
it("a class that isn't there says so, and leads back to the timetable", async () => {
  const { page } = await openMember("type", { rest: "zumba" });
  expect(textOf(page)).toContain("This page isn't here");
  await press(control(page, "See the timetable"));
  expect(app.get().view).toBe("timetable");
});
it("the list of classes leaves the children's out for a visitor", async () => {
  expect(textOf((await openMember("types")).page)).not.toContain("Kids Dance");
  expect(textOf((await openMember("types", { as: "jana" })).page)).toContain("Kids Dance 6–9");
});
