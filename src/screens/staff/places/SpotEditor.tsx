/**
 * Where each reformer, bike or mat stands before the instructor. A spot is dragged to its place, or moved with the arrow
 * keys; one that meets another changes places with it. One out of order says from when and until when.
 */
import { useRef, useState, type KeyboardEvent } from "react";

import { Btn, Chip, Icon, Mono, Note, TextField } from "../../../components/ui.tsx";
import { num, str, yes, type Row } from "../../../data/rows.ts";
import { addDays, dayIn } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { nameIn, rowsFor, todayOf } from "../../../staff/facts.ts";
import { Cols, Link, Pair, Panel, Problem, Select, Switch } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead, valueOf } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";
import { blockOf, spotOrder, type Setup } from "../Places.tsx";

const KINDS = ["reformer", "bike", "mat", "other"] as const;
/** A place no room uses, for the moment two spots change places. */
const ASIDE = { row: 50, col: 50 };

export function SpotEditor({ port, d, room, rooms, onRoom }: { port: StaffPort; d: Setup; room: Row; rooms: Row[]; onRoom: (id: string) => void }) {
  const { t, dir } = useI18n();
  const f = useFormat();
  const today = todayOf(port);
  const spots = d.spots.filter((s) => s["room_id"] === room["id"]).sort(spotOrder);
  const [on, setOn] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const drag = useRef<string | null>(null);
  const p = usePress();
  const at = (s: Row) => ({ row: num(s["row"]) ?? 1, col: num(s["col"]) ?? 1 });
  const cols = Math.max(5, ...spots.map((s) => at(s).col)) + 1;
  const lines = Math.max(1, ...spots.map((s) => at(s).row)) + 1;
  const picked = spots.find((s) => String(s["id"]) === on) ?? null;
  const move = (s: Row, to: { row: number; col: number }) => {
    const from = at(s);
    if (to.row < 1 || to.col < 1 || to.row > 49 || to.col > 49 || (to.row === from.row && to.col === from.col)) return;
    const there = spots.find((x) => at(x).row === to.row && at(x).col === to.col);
    void p.press(async () => {
      if (there !== undefined) await port.update("spots", String(there["id"]), ASIDE);
      await port.update("spots", String(s["id"]), to);
      if (there !== undefined) await port.update("spots", String(there["id"]), from);
    }).then((ok) => ok && setSaid(t("spots.nowAt", { name: str(s["name"]) ?? "", row: to.row, col: to.col })));
  };
  const key = (e: KeyboardEvent, s: Row) => {
    const { row, col } = at(s);
    const side = dir === "rtl" ? -1 : 1;
    const to = { ArrowUp: { row: row - 1, col }, ArrowDown: { row: row + 1, col }, ArrowLeft: { row, col: col - side }, ArrowRight: { row, col: col + side } }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    move(s, to);
  };
  const add = () => p.press(async () => {
    const next = Math.max(0, ...spots.map((s) => num(s["number"]) ?? 0)) + 1;
    const letters = /^\D*/.exec(str(spots[0]?.["name"]) ?? "")?.[0] ?? "";
    const free = Array.from({ length: 49 * cols }, (_, i) => ({ row: Math.floor(i / (cols - 1)) + 1, col: (i % (cols - 1)) + 1 })).find((c) => !spots.some((s) => at(s).row === c.row && at(s).col === c.col))!;
    const made = await port.create("spots", { room_id: room["id"], name: `${letters}${String(next)}`, number: next, kind: str(spots[0]?.["kind"]) ?? "mat", ...free });
    setOn(String(made["id"]));
  });
  const used = spots.filter((s) => yes(s["active"])).length;
  return (
    <Cols wide="1.7fr 1fr">
      <Panel title={<><bdi>{str(room["name"])}</bdi> · {nameIn(d.house.places, String(room["location_id"]))}</>} right={<><Chip tone={used === num(room["places"]) ? "t-n" : "t-warn"}>{t("spots.count", { n: used, of: num(room["places"]) ?? 0 })}</Chip><Btn small icon="plus" busy={p.busy} onClick={() => void add()}>{t("spots.add")}</Btn></>}>
        {rooms.length > 1 ? <Select label={t("s.room")} value={String(room["id"])} options={rooms.map((r) => ({ value: String(r["id"]), label: str(r["name"]) ?? "" }))} onChange={onRoom} /> : null}
        <div className="tiny row" style={{ justifyContent: "center", gap: 4 }}><Icon name="arrow-up" size={13} /> {t("spots.front")}</div>
        <div className="s-map" role="group" aria-label={t("spots.map", { name: str(room["name"]) ?? "" })} style={{ gridTemplateColumns: `repeat(${String(cols)}, minmax(56px, 1fr))` }}>
          {Array.from({ length: lines * cols }, (_, i) => ({ row: Math.floor(i / cols) + 1, col: (i % cols) + 1 })).map((c) => {
            const s = spots.find((x) => at(x).row === c.row && at(x).col === c.col);
            const cell = `${String(c.row)}:${String(c.col)}`;
            const drop = { onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(cell); }, onDragLeave: () => setOver(null), onDrop: () => { setOver(null); const moved = spots.find((x) => String(x["id"]) === drag.current); if (moved !== undefined) move(moved, c); } };
            if (s === undefined) return <div key={cell} className="s-cell" data-over={over === cell} style={{ gridRow: c.row, gridColumn: c.col }} {...drop} />;
            const id = String(s["id"]);
            const block = blockOf(d.blocks, id, today);
            const off = !yes(s["active"]) || (block !== null && String(block["from_on"]).slice(0, 10) <= today);
            const back = block?.["until_on"] == null ? null : f.day(addDays(String(block["until_on"]).slice(0, 10), 1));
            const state = !yes(s["active"]) ? t("s.notInUse") : block === null ? null : back === null ? t("spots.outShort") : t("spots.outUntil", { day: back });
            return (
              <button key={id} type="button" draggable className={`spot${off ? " off" : ""}`} data-over={over === cell} aria-pressed={id === on} style={{ gridRow: c.row, gridColumn: c.col }} aria-label={[str(s["name"]), t(`spotkind.${KINDS.find((k) => k === s["kind"]) ?? "other"}`), state, t("spots.at", c)].filter((x) => x !== null).join(", ")} onClick={() => setOn(id)} onKeyDown={(e) => key(e, s)} onDragStart={() => { drag.current = id; setOn(id); }} {...drop}>
                <Mono>{str(s["name"]) ?? ""}</Mono>{" "}
                <span>{t(`spotkind.${KINDS.find((k) => k === s["kind"]) ?? "other"}`)}</span>{" "}
                {state === null ? null : <span>{state}</span>}
              </button>
            );
          })}
        </div>
        <p className="vh" role="status">{said}</p>
        <Problem error={p.error} />
        <p className="tiny">{t("spots.how")}</p>
      </Panel>
      {picked === null ? <Panel title={t("s.spot")}><p className="sub">{t("spots.pickOne")}</p></Panel> : <SpotForm key={String(picked["id"])} port={port} spot={picked} block={blockOf(d.blocks, String(picked["id"]), today)} others={spots.filter((s) => s !== picked)} />}
    </Cols>
  );
}

function SpotForm({ port, spot, block, others }: { port: StaffPort; spot: Row; block: Row | null; others: Row[] }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const id = String(spot["id"]);
  const today = todayOf(port);
  const [name, setName] = useState(str(spot["name"]) ?? "");
  const [number, setNumber] = useState(String(num(spot["number"]) ?? ""));
  const [kind, setKind] = useState(str(spot["kind"]) ?? "other");
  const [out, setOut] = useState(block !== null);
  const [from, setFrom] = useState(block === null ? today : String(block["from_on"]).slice(0, 10));
  // The table keeps the last day it can't be used; people say the first day it can.
  const [back, setBack] = useState(block?.["until_on"] == null ? "" : addDays(String(block["until_on"]).slice(0, 10), 1));
  const p = usePress();
  const n = Number(number);
  const wrong = {
    name: name.trim() === "" ? t("form.empty") : others.some((o) => o["name"] === name.trim()) ? t("spots.nameTwice") : undefined,
    number: !Number.isInteger(n) || n < 1 || n > 500 ? t("form.between", { from: 1, to: 500 }) : others.some((o) => num(o["number"]) === n) ? t("spots.nameTwice") : undefined,
    back: out && back !== "" && back <= from ? t("spots.backOrder") : undefined,
  };
  // Whoever booked it meanwhile needs another one: said here, and moved in the class.
  const booked = valueOf(useRead(async () => {
    if (!out) return [];
    const rows = await rowsFor(port, "bookings", "spot_id", [id], [{ column: "starts_at", op: "gte", value: new Date(port.now()).toISOString() }, { column: "state", op: "in", value: ["held", "booked"] }]);
    return rows.filter((b) => { const day = dayIn(String(b["starts_at"]), port.zone()); return day >= from && (back === "" || day < back); });
  }, [port, id, out, from, back])) ?? [];
  const save = () => p.press(async () => {
    await port.update("spots", id, { name: name.trim(), number: n, kind });
    const days = { from_on: from, until_on: back === "" ? null : addDays(back, -1) };
    if (out && block === null) await port.create("spot_blocks", { spot_id: id, ...days, reason: null });
    else if (out && block !== null) await port.update("spot_blocks", String(block["id"]), days);
    else if (block !== null) await port.remove("spot_blocks", String(block["id"]));
  }).then((ok) => ok && tell(t("s.saved")));
  const active = yes(spot["active"]);
  return (
    <Panel title={t("spots.one", { name: str(spot["name"]) ?? "" })}>
      <Pair>
        <TextField label={t("s.name")} className="m" value={name} maxLength={8} error={wrong.name} onChange={(e) => setName(e.target.value)} />
        <TextField label={t("spots.number")} type="number" min={1} max={500} className="m" value={number} error={wrong.number} onChange={(e) => setNumber(e.target.value)} />
      </Pair>
      <Select label={t("kind.sort")} value={kind} options={KINDS.map((k) => ({ value: k, label: t(`spotkind.${k}`) }))} onChange={setKind} />
      <Switch on={out} onChange={setOut} label={t("spots.outTitle")} sub={t("spots.outSub")} />
      {out ? (
        <Pair>
          <TextField label={t("shut.from")} type="date" className="m" value={from} onChange={(e) => setFrom(e.target.value)} />
          <TextField label={t("spots.back")} type="date" className="m" min={addDays(from, 1)} hint={t("spots.backHint")} error={wrong.back} value={back} onChange={(e) => setBack(e.target.value)} />
        </Pair>
      ) : null}
      {booked.length > 0 ? <Note tone="t-warn" icon="users-round">{t("spots.booked", { n: booked.length })} {booked.slice(0, 5).map((b) => <span key={String(b["id"])} style={{ display: "block" }}><Link view="session" rest={String(b["session_id"])}>{str(b["title"])} <Mono>{f.when(String(b["starts_at"]))}</Mono></Link></span>)}</Note> : null}
      {block !== null && str(block["made_by"]) !== null ? <p className="tiny">{rich("spots.setBy", { name: <bdi>{str(block["made_by"])}</bdi>, when: f.when(String(block["created_at"])) })}</p> : null}
      <Problem error={p.error} />
      <div className="row wrap" style={{ justifyContent: "flex-end" }}>
        <Btn kind="quiet" busy={p.busy} onClick={() => void p.press(async () => { await port.update("spots", id, { active: !active }); })}>{t(active ? "spots.takeAway" : "spots.putBack")}</Btn>
        <Btn kind="primary" busy={p.busy} disabled={Object.values(wrong).some((x) => x !== undefined)} onClick={() => void save()}>{t("s.save")}</Btn>
      </div>
    </Panel>
  );
}
