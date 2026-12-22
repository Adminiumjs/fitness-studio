// @vitest-environment happy-dom
/** The demo's page: both sides drawn in turn, and what the list did told on each, once. */
import { act } from "react";
import { afterEach, beforeEach, expect, it } from "vitest";

import { clean, draw, settle } from "../testing/render.tsx";
import { DemoRoot } from "./boot.tsx";
import { move, show, startOver } from "./stage.ts";

const words = () => (document.body.textContent ?? "").replace(/\s+/g, " ");
beforeEach(async () => { await startOver(); });
afterEach(clean);

it("tells Lena she is in, and the desk who gave the place up and that it costs them nothing", async () => {
  await draw(<DemoRoot />);
  expect(words()).toContain("Hafenlicht Studio is made up for this demo.");
  expect(words()).not.toContain("You’re in");
  await act(() => move("cancel"));
  await settle();
  expect(words()).toContain("You’re in: Reformer Flow, Thu 15 Oct, 18:00, spot R7. One class of your Ten Classes is used, 6 left.");
  await act(() => show("desk"));
  await settle();
  expect(words()).toContain("Svenja Paulsen cancelled late, and the waiting list filled the place. Lena Koch is booked on spot R7 with Ten Classes (6 left) and has been told. Svenja loses nothing and gets no mark");
  await act(async () => { [...document.querySelectorAll<HTMLButtonElement>('button[aria-label="Close"]')][0]!.click(); });
  expect(words()).not.toContain("cancelled late, and");
});
it("tells it in German too", async () => {
  await draw(<DemoRoot />, "de-DE");
  await act(() => move("cancel"));
  await settle();
  expect(words()).toContain("Du bist dabei: Reformer Flow");
});
