/**
 * Book somebody at the desk: a walk-in, or a place added for later. Who they are is typed exactly (an address, or the code
 * of a pass); what pays for the class, and why it can't be booked, is Adminium's answer drawn as it comes.
 */
import { useState, type FormEvent } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Avatar, Btn, Chip, Mono, Note, Radio, TextField } from "../../../components/ui.tsx";
import { num, yes } from "../../../data/rows.ts";
import type { SheetWay } from "../../../data/answers.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { DeskSheet, HandWay, Pays, Who } from "../../../staff/desk.ts";
import { firstName, isPast, nameIn, type House, type Klass } from "../../../staff/facts.ts";
import { Choices, Pair, Problem, Select, Waits } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";
import { RefusalNote, wayKey, WayLine } from "./Refusal.tsx";

export const handWays = (house: House): HandWay[] => (["till", "terminal", "bank"] as const).filter((w) => yes(house.settings[`hand_${w}`]));

/** How a price is paid: by a link, or outside Adminium with the studio's own record. Notes and coins are not among them. */
export function PayPart({ house, name, amount, value, onChange }: { house: House; name: string; amount: number; value: Pays; onChange: (pays: Pays) => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const ways = handWays(house);
  const by = value.by;
  return (
    <>
      <Choices legend={t("pay.how", { name, amount: f.money(amount) })}>
        <Radio name="pays" checked={by === "link"} onChange={() => onChange({ by: "link" })} label={t("pay.link")} sub={t("pay.linkSub")} />
        {ways.length > 0 ? <Radio name="pays" checked={by !== "link"} onChange={() => onChange({ by: ways[0]!, receipt: "" })} label={t("pay.outside")} sub={t("pay.outsideSub")} /> : null}
      </Choices>
      {by !== "link" ? (
        <Pair>
          <Select label={t("pay.way")} value={by} options={ways.map((w) => ({ value: w, label: t(`pay.${w}`) }))} onChange={(w) => onChange({ by: w as HandWay, receipt: value.receipt })} />
          <TextField label={t(by === "till" ? "pay.receipt" : "pay.reference")} className="m" value={value.receipt} onChange={(e) => onChange({ by, receipt: e.target.value })} required={by === "till"} autoComplete="off" />
        </Pair>
      ) : null}
    </>
  );
}
export const paysReady = (pays: Pays): boolean => pays.by !== "till" || pays.receipt.trim() !== "";

export function AddPerson({ port, house, klass, walkIn = false, who, onClose }: { port: StaffPort; house: House; klass: Klass; walkIn?: boolean; who?: Who; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [typed, setTyped] = useState("");
  const [sheet, setSheet] = useState<DeskSheet | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [spot, setSpot] = useState<string>("");
  const [payer, setPayer] = useState<string | null>(null);
  const [pays, setPays] = useState<Pays>({ by: "link" });
  const find = usePress();
  const save = usePress();
  const open = port.desk.open("book");
  const look = (by: Who) => find.press(async () => {
    const found = await port.desk.sheet(klass.id, by);
    setSheet(found);
    setPicked(wayKey(found.ways.find((w) => w.canBook)));
    setSpot(found.spots?.[0]?.id ?? "");
    setPayer(found.payers[0]?.id ?? null);
  });
  const [asked, setAsked] = useState(false);
  if (who !== undefined && !asked && open) {
    setAsked(true);
    void look(who);
  }
  const way: SheetWay | undefined = sheet?.ways.find((w) => wayKey(w) === picked && w.canBook);
  const first = firstName(sheet?.person.name ?? "");
  const price = num(way?.price) ?? 0;
  const link = way?.way === "single" && pays.by === "link";
  const ready = sheet !== null && sheet.refusal === null && way !== undefined && (way.way !== "single" || paysReady(pays));
  const submit = () =>
    save.press(async () => {
      const done = await port.desk.book({ session: klass.id, person: sheet!.person.id, ...(payer === null ? {} : { payer }), way: way!.way, id: way!.id, spot: spot === "" ? null : spot, ...(way!.way === "single" ? { pays } : {}) });
      tell(t(done.held ? "walkin.sent" : isPast(port, klass.startsAt) ? "walkin.in" : "walkin.booked", { name: sheet!.person.name }));
      onClose();
    });
  const search = (e: FormEvent) => {
    e.preventDefault();
    if (typed.trim() !== "") void look({ exact: typed });
  };
  return (
    <Sheet
      title={rich(walkIn ? "walkin.head" : "add.head", { title: <bdi>{klass.title}</bdi>, time: f.time(klass.startsAt) })}
      onClose={onClose}
      foot={
        open ? (
          <>
            <Btn kind="quiet" onClick={onClose}>{t("s.cancel")}</Btn>
            <Btn kind="primary" busy={save.busy} disabled={!ready} icon={link ? "send" : "check"} onClick={() => void submit()}>
              {sheet === null ? t("walkin.book") : t(link ? "walkin.sendLink" : "walkin.bookName", { name: first })}
            </Btn>
          </>
        ) : undefined
      }
    >
      <p className="sub">
        {nameIn(house.rooms, klass.roomId)}
        {klass.teacherId === null ? "" : ` · ${t("s.with", { name: firstName(nameIn(house.teachers, klass.teacherId)) })}`} · {rich("s.bookedOf", { n: klass.booked, of: klass.places })}
      </p>
      {!open ? <Waits door="book" /> : (
        <>
          {who === undefined ? (
            <form onSubmit={search} className="row" style={{ alignItems: "flex-end", gap: 8 }}>
              <div className="grow">
                <TextField label={t("find.exact")} hint={t("find.exactHint")} value={typed} onChange={(e) => { setTyped(e.target.value); setSheet(null); find.clear(); }} autoComplete="off" autoCapitalize="none" spellCheck={false} type="text" inputMode="email" />
              </div>
              <Btn type="submit" busy={find.busy} style={{ marginBottom: 24 }}>{t("find.find")}</Btn>
            </form>
          ) : null}
          <Problem error={find.error} />
          {sheet !== null ? (
            <>
              <div className="card pad-s row" style={{ gap: 10 }} role="status">
                <Avatar name={sheet.person.name} />
                <span className="grow">
                  <b dir="auto">{sheet.person.name}</b>
                  <span className="tiny" style={{ display: "block" }}>
                    {[sheet.person.home === null ? null : t("find.home", { place: nameIn(house.places, sheet.person.home) }), sheet.ways.some((w) => w.way !== "single") ? null : t("find.holdsNothing"), sheet.signed ? null : t("find.unsigned")].filter((x) => x !== null).join(" · ")}
                  </span>
                </span>
                <Chip tone="t-pos">{t("find.found")}</Chip>
              </div>
              {sheet.refusal !== null ? <RefusalNote refusal={sheet.refusal} name={first} /> : (
                <>
                  {sheet.prepared !== null ? <Note icon="link">{rich("walkin.prepared", { what: <bdi>{sheet.prepared.name}</bdi>, amount: f.money(sheet.prepared.amount), when: f.when(sheet.prepared.sentAt) })}</Note> : null}
                  {sheet.ways.length === 0 ? <Note tone="t-warn" icon="circle-alert">{t("refusal.nothing")}</Note> : null}
                  {sheet.ways.length > 1 || sheet.ways[0]?.canBook === false || sheet.ways[0]?.way !== "single" ? (
                    <Choices legend={t("walkin.with")}>
                      {sheet.ways.map((w) => (w.canBook ? <Radio key={wayKey(w)} name="way" checked={picked === wayKey(w)} onChange={() => setPicked(wayKey(w))} label={<WayLine way={w} />} sub={<WayLine way={w} sub />} /> : <p key={wayKey(w)} className="tiny"><WayLine way={w} />: <RefusalNote refusal={{ reason: w.reason ?? "", params: w.params ?? {} }} name={first} bare /></p>))}
                    </Choices>
                  ) : null}
                  {sheet.payers.length > 1 ? <Select label={t("walkin.payer")} value={payer ?? ""} options={sheet.payers.map((p) => ({ value: p.id, label: p.name }))} onChange={setPayer} /> : null}
                  {sheet.spots !== null ? <Select label={t("s.spot")} hint={<>{t("walkin.free")} <Mono>{sheet.spots.map((s) => s.name).join(", ")}</Mono></>} value={spot} options={sheet.spots.map((s) => ({ value: s.id, label: s.name }))} onChange={setSpot} /> : null}
                  {way?.way === "single" ? <PayPart house={house} name={first} amount={price} value={pays} onChange={setPays} /> : null}
                  {!sheet.signed ? <Note tone="t-warn" icon="scroll-text">{t("walkin.unsigned", { name: first })}</Note> : null}
                  {way?.way === "single" && num(house.settings["vat_rate"]) ? <p className="tiny">{t("price.soldBy", { studio: String(house.settings["studio_name"] ?? ""), rate: num(house.settings["vat_rate"])! })}</p> : null}
                </>
              )}
            </>
          ) : null}
          <Problem error={save.error} />
        </>
      )}
    </Sheet>
  );
}
