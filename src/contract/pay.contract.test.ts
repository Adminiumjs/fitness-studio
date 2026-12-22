/** WHAT A CLASS PAYS ITS INSTRUCTOR, with Earnings as it is released: the line it writes, who reads it on which page, and no pay lost for somebody Earnings did not know yet. */
import { describe, expect, it } from "vitest";

import { ENGINES, serverVersion, until } from "../testing/contract-harness.ts";
import { DAY, HOUR, PORT_BASE, studioOn, why, ZONE, type Row } from "../testing/studio.ts";
import { dayIn } from "../i18n/format.ts";
import { hasEarnings, linesSince, paidElsewhere, payeesOf, payGaps, payoutsOf, statementsOf, writeGap } from "../staff/pay.ts";
import type { StaffPort } from "../staff/port.ts";

describe.skipIf(why !== null)(`what a class pays${why === null ? ` (${serverVersion()})` : `, skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available]) =>
    describe.skipIf(!available)(`on ${engine}`, () => {
      const { owner, at, staff, now, later, url, rows, row, make, set, klass, portOf } = studioOn(engine, "pay", PORT_BASE + 30);
      const from = () => new Date(now() - 40 * DAY).toISOString().slice(0, 10);
      /** A class of theirs that ran, was marked as taught with so many people, and whose corrections are over. */
      const settled = async (teachers: Row[]): Promise<Row[]> => {
        const starts = now() + 2 * HOUR;
        const made: Row[] = [];
        for (const [i, t] of teachers.entries()) made.push(await klass({ at: starts, instructor_id: t["id"], ...(i > 0 ? { room_id: at.loft["id"] } : {}) }));
        await later(starts + HOUR + 60_000);
        for (const s of made) await set("sessions", s["id"], { state: "taught", heads_counted: 6 });
        await later(starts + 50 * HOUR);
        for (const s of made) await until(async () => ((await row("sessions", s["id"]))["state"] === "settled" ? true : undefined), "the corrections to end", 150_000, 1_000);
        return made;
      };
      let owns: StaffPort;
      let anna: Row;

      it("a settled class is one line on the owner's Pay lines, on its instructor's My pay, and on nobody else's", async () => {
        owns = await portOf(owner);
        anna = await make("earnings_payees", { name: "Anna Petersen", kind: "instructor", code: "AP-01" });
        expect(await payeesOf(owns)).toEqual([{ id: String(anna["id"]), name: "Anna Petersen", code: "AP-01" }]);
        await set("instructors", at.anna["id"], { payee_code: "AP-01", payee_id: anna["id"] });
        const [s] = await settled([at.anna]);
        const line = { payee: String(anna["id"]), kind: "class", title: "Vinyasa Yoga", amount: 28, session: String(s!["id"]), on: dayIn(String(s!["starts_at"]), ZONE), why: null };
        for (const port of [owns, await portOf(staff.anna.caller), await portOf(staff.manager.caller)]) {
          expect(hasEarnings(port)).toBe(true);
          expect(await linesSince(port, from())).toMatchObject([line]);
        }
        expect(await linesSince(await portOf(staff.felix.caller), from())).toEqual([]);
        expect(hasEarnings(await portOf(staff.desk.caller))).toBe(false);
        expect((await payGaps(owns, from())).map((g) => g.teacher["name"])).not.toContain("Anna Petersen");
      }, 400_000);

      it("a class of somebody with no payee settles all the same, is named to the owner, and is paid once they are there", async () => {
        // Felix has no code at all; Greta has one that Earnings does not know.
        await set("instructors", at.greta["id"], { payee_code: "GS-01" });
        const [his, hers] = await settled([at.felix, at.greta]);
        const gaps = async () => (await payGaps(owns, from())).map((g) => [g.teacher["name"], g.payee?.code ?? null, g.linked, g.classes.map((c) => c.id), g.stuck.length]);
        expect(await gaps()).toEqual([["Felix Brenner", null, false, [String(his!["id"])], 0], ["Greta Sommer", null, false, [String(hers!["id"])], 0]]);
        // Told to the owner alone; and nobody else has a line written, or a class put aside.
        for (const who of ["manager", "other", "anna", "felix"] as const) {
          expect(await payGaps(await portOf(staff[who].caller), from()), who).toEqual([]);
          for (const values of [{ pay_late_code: "AP-01" }, { pay_elsewhere: true }]) expect((await staff[who].caller.patch(`${url("sessions")}/${String(his!["id"])}`, { values })).status, `${who} ${JSON.stringify(values)}`).toBeGreaterThanOrEqual(400);
        }
        expect((await staff.desk.caller.patch(`${url("sessions")}/${String(his!["id"])}`, { values: { pay_late_code: "AP-01" } })).status).toBeGreaterThanOrEqual(400);
        // Nor is a class made as one paid already.
        const starts = now() + 20 * DAY;
        const fresh = { class_type_id: at.yoga["id"], room_id: at.hall["id"], instructor_id: at.felix["id"], places: 9, starts_at: new Date(starts).toISOString(), ends_at: new Date(starts + HOUR).toISOString() };
        for (const who of ["manager", "desk"] as const) expect((await staff[who].caller.post(url("sessions"), { values: { ...fresh, pay_elsewhere: true } })).status, who).toBeGreaterThanOrEqual(400);
        expect((await staff.manager.caller.post(url("sessions"), { values: fresh })).status).toBe(201);

        await make("earnings_payees", { name: "Greta Sommer", kind: "instructor", code: "GS-01" });
        const greta = (await payGaps(owns, from())).find((g) => g.teacher["name"] === "Greta Sommer")!;
        expect([greta.payee?.code, greta.linked, greta.classes.length]).toEqual(["GS-01", false, 1]);
        expect(await writeGap(owns, greta, greta.payee!)).toBe(1);
        const felix = await make("earnings_payees", { name: "Felix Brenner", kind: "instructor", code: "FB-01" });
        await set("instructors", at.felix["id"], { payee_code: "FB-01" });
        const gap = (await payGaps(owns, from())).find((g) => g.teacher["name"] === "Felix Brenner")!;
        await writeGap(owns, gap, gap.payee!);
        expect(await gaps()).toEqual([]);
        expect(await linesSince(await portOf(staff.felix.caller), from())).toMatchObject([{ payee: String(felix["id"]), amount: 28, session: String(his!["id"]), title: "Vinyasa Yoga" }]);
        expect(await linesSince(owns, from())).toHaveLength(3);
      }, 500_000);

      it("a class with a line gets no second one", async () => {
        const [s] = (await rows("sessions")).filter((x) => x["instructor_id"] === at.anna["id"] && x["state"] === "settled");
        const reply = await owner.patch(`${url("sessions")}/${String(s!["id"])}`, { values: { pay_late_code: "AP-01" } });
        expect(reply.status, JSON.stringify(reply.body)).toBeGreaterThanOrEqual(400);
        expect((await linesSince(owns, from())).filter((l) => l.session === String(s!["id"]))).toHaveLength(1);
      }, 120_000);

      it("paid another way: no longer asked about; a code named too early writes nothing before the corrections end", async () => {
        await set("instructors", at.greta["id"], { payee_code: null, payee_id: null });
        const [s] = await settled([at.greta]);
        const gap = (await payGaps(owns, from())).find((g) => g.teacher["name"] === "Greta Sommer");
        expect(gap!.classes.map((c) => c.id)).toEqual([String(s!["id"])]);
        await paidElsewhere(owns, gap!.classes);
        expect((await payGaps(owns, from())).flatMap((g) => g.classes)).toEqual([]);

        const early = await klass({ instructor_id: at.anna["id"] });
        const before = (await linesSince(owns, from())).length;
        await owner.patch(`${url("sessions")}/${String(early["id"])}`, { values: { pay_late_code: "AP-01" } });
        expect(await linesSince(owns, from())).toHaveLength(before);
      }, 500_000);

      it("a correction, a statement and its payout are read as Earnings writes them", async () => {
        await make("earnings_corrections", { payee_id: anna["id"], amount: 2, why: "A check-in was added by hand" });
        const paid = await set("earnings_payees", anna["id"], { tax_number: "DE000000000" });
        const made = await make("earnings_statements", { payee_id: paid["id"], period_to: dayIn(new Date(now() + 30 * DAY).toISOString(), ZONE) });
        await make("earnings_payouts", { payee_id: anna["id"], statement_id: made["id"], amount: 30, paid_on: dayIn(new Date(now()).toISOString(), ZONE), method: "bank-transfer" });
        for (const port of [owns, await portOf(staff.anna.caller)]) {
          expect((await linesSince(port, from())).filter((l) => l.kind === "correction")).toMatchObject([{ amount: 2, session: null, why: "A check-in was added by hand" }]);
          expect(await statementsOf(port)).toMatchObject([{ id: String(made["id"]), total: 30, lines: 2, paid: 30 }]);
          expect(await payoutsOf(port)).toMatchObject([{ statement: String(made["id"]), amount: 30, way: "bank-transfer" }]);
        }
        expect(await statementsOf(await portOf(staff.felix.caller))).toEqual([]);
      }, 200_000);
    }),
  );
});
