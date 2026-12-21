/** What a member chose to share with whoever teaches them: opened one at a time, never in a list, each opening kept by Adminium. */
import { Sheet } from "../../../components/Sheet.tsx";
import { Note } from "../../../components/ui.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { firstName, type Klass } from "../../../staff/facts.ts";
import { Pending } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { useRead } from "../../../staff/read.ts";
import type { Seat } from "../Session.tsx";

export function HealthNote({ port, klass, seat, onClose }: { port: StaffPort; klass: Klass; seat: Seat; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const read = useRead(() => port.desk.health(seat.person, klass.id), [port, seat.id]);
  return (
    <Sheet title={<>{t("shared.title")} · <bdi>{seat.name}</bdi></>} onClose={onClose}>
      <Pending read={read} />
      {read.status === "ready" ? (
        <>
          <blockquote className="s-quote" dir="auto">{read.value.answer}</blockquote>
          <p className="tiny">{rich("shared.confirmed", { day: f.day(read.value.confirmedOn) })}{read.value.givenBy === null ? null : <> · {rich("shared.givenBy", { name: <bdi>{read.value.givenBy}</bdi> })}</>}</p>
        </>
      ) : null}
      <Note icon="lock">{t("shared.why", { name: firstName(seat.name) })}</Note>
    </Sheet>
  );
}
