/** One booking at the desk: another spot, the place given up with what that costs, or excused. Adminium says what it costs. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { SpotGrid } from "../../../components/SpotGrid.tsx";
import { Btn, Note } from "../../../components/ui.tsx";
import type { Spot } from "../../../data/port.ts";
import { idOf, num } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { firstName, rowsFor, type Klass } from "../../../staff/facts.ts";
import { Pending, Problem, Switch } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";
import type { Seat } from "../Session.tsx";

export function BookingSheet({ port, klass, seat, spots, onClose }: { port: StaffPort; klass: Klass; seat: Seat; spots: Spot[] | null; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  const first = firstName(seat.name);
  const mine = idOf(seat.row["spot_id"]);
  const [spot, setSpot] = useState<string | null>(mine);
  const [excused, setExcused] = useState(seat.row["excused"] === true);
  const read = useRead(() => (seat.state === "booked" || seat.state === "held" ? port.desk.sheet(klass.id, { person: seat.person }) : Promise.resolve(null)), [port, seat.id]);
  const booking = read.status === "ready" ? read.value?.booking ?? null : null;
  const fee = num(booking?.loses.fee);
  // Excused: no mark counts, and a flat fee that was not asked for yet is let go with it.
  const excuse = async () => {
    await port.update("bookings", seat.id, { excused });
    if (excused) for (const fee of await rowsFor(port, "fees", "booking_id", [seat.id], [{ column: "state", op: "eq", value: "waiting" }])) await port.update("fees", String(fee["id"]), { state: "waived" });
  };
  const done = (words: string) => (ok: boolean) => {
    if (!ok) return;
    tell(words);
    onClose();
  };
  const lost = booking === null ? null : !booking.late ? rich("giveup.free", { when: f.when(booking.freeUntil) }) : booking.loses.kind === "credit" ? t("giveup.credit") : booking.loses.kind === "price" ? t("giveup.price") : fee !== null ? rich("giveup.fee", { amount: f.money(fee) }) : t("giveup.mark");
  return (
    <Sheet title={<bdi>{seat.name}</bdi>} onClose={onClose}>
      <p className="sub">{klass.title} · {rich("s.at", { when: f.when(klass.startsAt) })}</p>
      {seat.state === "no_show" ? (
        <>
          <Switch on={excused} onChange={setExcused} label={t("excuse.title")} sub={t("excuse.sub")} />
          <Btn kind="primary" busy={p.busy} disabled={excused === (seat.row["excused"] === true)} onClick={() => void p.press(excuse).then(done(t("excuse.done")))}>{t("s.save")}</Btn>
        </>
      ) : (
        <>
          <Pending read={read} />
          {read.status === "ready" ? (
            <>
              {spots !== null && seat.state === "booked" ? (
                <section className="col">
                  <h3 className="h3">{t("spots.move")}</h3>
                  <SpotGrid spots={spots.map((s) => (s.id === mine ? { ...s, state: "free" as const } : s))} chosen={spot} onPick={setSpot} room="" words={t("spots.theirs")} />
                  <Btn busy={p.busy} disabled={spot === mine || spot === null} onClick={() => void p.press(() => port.desk.moveSpot({ session: klass.id, person: seat.person, spot: spot! })).then(done(t("spots.moved", { name: first })))}>{t("spots.moveDo")}</Btn>
                </section>
              ) : null}
              <section className="col">
                <h3 className="h3">{t("giveup.title", { name: first })}</h3>
                {lost !== null ? <Note tone={booking?.late === true ? "t-warn" : "t-pos"} icon={booking?.late === true ? "circle-alert" : "circle-check"}>{lost}</Note> : null}
                {booking?.late === true ? <Switch on={excused} onChange={setExcused} label={t("excuse.title")} sub={t("excuse.sub")} /> : null}
                <Btn kind="danger" busy={p.busy} onClick={() => void p.press(async () => { await port.desk.giveUp({ session: klass.id, person: seat.person, ...(excused ? { excused: true } : {}) }); }).then(done(t("giveup.done", { name: first })))}>{t("giveup.do")}</Btn>
              </section>
            </>
          ) : null}
        </>
      )}
      <Problem error={p.error} />
    </Sheet>
  );
}
