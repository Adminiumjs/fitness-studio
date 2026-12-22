/** What a member chose to share with whoever teaches them and the owner: opened one at a time, never in a list, each opening kept by Adminium. */
import { Sheet } from "../../../components/Sheet.tsx";
import { Note } from "../../../components/ui.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { firstName } from "../../../staff/facts.ts";
import { Pending } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { useRead } from "../../../staff/read.ts";

export function HealthNote({ port, session, person, onClose }: { port: StaffPort; session: string | null; person: { id: string; name: string }; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const read = useRead(() => port.desk.health(person.id, session), [port, person.id, session]);
  return (
    <Sheet title={<>{t("shared.title")} · <bdi>{person.name}</bdi></>} onClose={onClose}>
      <Pending read={read} />
      {read.status === "ready" ? (
        <>
          <dl className="s-quote col" style={{ gap: 8 }}>{read.value.lines.map((l) => <div key={l.question}><dt className="tiny"><bdi>{l.question}</bdi></dt><dd dir="auto">{l.answer}</dd></div>)}</dl>
          <p className="tiny">{rich("shared.confirmed", { day: f.day(read.value.confirmedOn) })}{read.value.givenBy === null ? null : <> · {rich("shared.givenBy", { name: <bdi>{read.value.givenBy}</bdi> })}</>}</p>
        </>
      ) : null}
      <Note icon="lock">{t(port.me().role === "owner" ? "shared.whyOwner" : "shared.why", { name: firstName(person.name) })}</Note>
    </Sheet>
  );
}
