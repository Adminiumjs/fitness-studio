/** Which of today's classes somebody walks in for: those with a place left, soonest first. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Mono } from "../../../components/ui.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { isPast, nameIn, type House, type Klass } from "../../../staff/facts.ts";
import type { StaffPort } from "../../../staff/port.ts";
import { AddPerson } from "./AddPerson.tsx";

export function PickClass({ port, house, classes, onClose }: { port: StaffPort; house: House; classes: Klass[]; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const [picked, setPicked] = useState<Klass | null>(null);
  const open = classes.filter((c) => c.state === "planned" && !isPast(port, c.endsAt));
  if (picked !== null) return <AddPerson port={port} house={house} klass={picked} walkIn onClose={onClose} />;
  return (
    <Sheet title={t("walkin.title")} onClose={onClose}>
      <p className="sub">{open.length === 0 ? t("walkin.noClass") : t("walkin.which")}</p>
      <ul className="col" style={{ gap: 8 }}>
        {open.map((c) => {
          const full = c.booked >= c.places;
          return (
            <li key={c.id}>
              <button type="button" className="line-btn" disabled={full} onClick={() => setPicked(c)}>
                <Mono>{f.span(c.startsAt, c.endsAt)}</Mono>
                <span className="grow">
                  <b>{c.title}</b>
                  <span className="tiny" style={{ display: "block" }}>{nameIn(house.rooms, c.roomId)}, {nameIn(house.places, c.placeId)}</span>
                </span>
                <span className="tiny">{full ? t("class.full") : t("s.nFree", { n: c.places - c.booked })}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
