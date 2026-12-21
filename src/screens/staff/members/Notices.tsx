/**
 * Withdrawals sent without signing in, for the owner: words as somebody typed them. The studio finds the order or the
 * membership they mean, takes back what was sold and gives the money back within fourteen days, then ticks it off.
 */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Chip, Mono, Note, Radio } from "../../../components/ui.tsx";
import { idOf, num, str, yes, type Row } from "../../../data/rows.ts";
import { addDays } from "../../../i18n/format.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { rowsFor } from "../../../staff/facts.ts";
import { Page } from "../../../staff/Frame.tsx";
import { Choices, Facts, Item, Link, Panel, Pending, Problem, TextArea } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead } from "../../../staff/read.ts";
import { goStaff, tell } from "../../../staff/state.ts";

/** Money back is due so many days after a withdrawal arrives. */
const DAYS = 14;

export function Notices({ port }: { port: StaffPort }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [open, setOpen] = useState<Row | null>(null);
  const read = useRead(async () => (await port.rows("withdrawal_notices")).sort((a, b) => String(b["received_at"]).localeCompare(String(a["received_at"]))), [port]);
  const all = read.status === "ready" ? read.value : [];
  const waiting = all.filter((n) => !yes(n["checked"]));
  const done = all.filter((n) => yes(n["checked"]));
  const due = (n: Row) => addDays(f.dayOf(String(n["received_at"])), DAYS);
  const line = (n: Row, action: boolean) => (
    <Item key={String(n["id"])} icon="undo-2" tone="var(--warn)" title={<><bdi>{str(n["name"])}</bdi> · <bdi>{str(n["order_ref"])}</bdi></>} sub={<>{rich("ask.received", { when: f.when(String(n["received_at"])) })} · {rich("notice.by", { day: f.day(due(n)) })}</>} action={action ? <Btn small kind="primary" onClick={() => setOpen(n)}>{t("s.open")}</Btn> : <Chip tone="t-pos">{t("notice.done")}</Chip>} />
  );
  return (
    <Page title={t("notice.title")} sub={t("notice.sub")} actions={<Btn small icon="chevron-left" onClick={() => goStaff("members")}>{t("staffnav.members")}</Btn>}>
      <Pending read={read} />
      {read.status === "ready" ? (
        <>
          <Panel title={t("ask.waiting")}>{waiting.length === 0 ? <p className="sub">{t("notice.none")}</p> : <ul>{waiting.map((n) => line(n, true))}</ul>}</Panel>
          {done.length > 0 ? <Panel title={t("notice.dealt")}><ul>{done.map((n) => line(n, false))}</ul></Panel> : null}
        </>
      ) : null}
      {open !== null ? <Deal port={port} notice={open} due={due(open)} onClose={() => setOpen(null)} /> : null}
    </Page>
  );
}

function Deal({ port, notice: n, due, onClose }: { port: StaffPort; notice: Row; due: string; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  const [picked, setPicked] = useState<string | null>(idOf(n["order_id"]) === null ? null : `order:${String(n["order_id"])}`);
  const [note, setNote] = useState(str(n["staff_note"]) ?? "");
  // Who it is, by the address the receipt went to: looked up here, never told to whoever sent it.
  const read = useRead(async () => {
    const [person] = await port.rows("people", { where: [{ column: "email", op: "eq", value: String(n["email"]).toLowerCase() }] });
    if (person === undefined) return { person: null, orders: [], memberships: [], plans: [] as Row[] };
    const [orders, memberships, plans] = await Promise.all([rowsFor(port, "orders", "person_id", [String(person["id"])]), port.rows("memberships", { where: [{ column: "person_id", op: "eq", value: person["id"] }] }), port.rows("membership_plans")]);
    const lines = await rowsFor(port, "order_lines", "order_id", orders.map((o) => String(o["id"])));
    return { person, orders: orders.filter((o) => o["state"] !== "lapsed").map((o) => ({ o, name: lines.filter((l) => l["order_id"] === o["id"]).map((l) => str(l["name"]) ?? "").join(", ") })), memberships, plans };
  }, [port, n["id"]]);
  const d = read.status === "ready" ? read.value : null;
  const order = d?.orders.find((x) => `order:${String(x.o["id"])}` === picked) ?? null;
  const takeBack = () => p.press(async () => {
    await port.update("withdrawal_notices", String(n["id"]), { order_id: order!.o["id"] });
    await port.update("orders", String(order!.o["id"]), { state: "withdrawn" });
  }).then((ok) => ok && tell(t("notice.taken")));
  const finish = () => p.press(async () => { await port.update("withdrawal_notices", String(n["id"]), { checked: true, staff_note: note.trim() || null, ...(order === null ? {} : { order_id: order.o["id"] }) }); }).then((ok) => { if (ok) { tell(t("notice.finished")); onClose(); } });
  return (
    <Sheet title={<>{t("notice.one")} <Mono>{str(n["number"]) ?? ""}</Mono></>} onClose={onClose} foot={<><Btn kind="quiet" onClick={onClose}>{t("s.cancel")}</Btn><Btn kind="primary" busy={p.busy} onClick={() => void finish()}>{t("notice.finish")}</Btn></>}>
      <Facts rows={[
        [t("s.name"), <bdi key="n">{str(n["name"])}</bdi>], [t("notice.words"), <bdi key="w">{str(n["order_ref"])}{str(n["which"]) === null ? null : <> · {str(n["which"])}</>}</bdi>], [t("location.email"), <bdi key="e" dir="ltr">{str(n["email"])}</bdi>],
        [t("ask.receivedAt"), <Mono key="r">{f.when(String(n["received_at"]))}</Mono>], [t("notice.moneyBy"), <Mono key="b">{f.dayYear(due)}</Mono>],
      ]} />
      <Pending read={read} />
      {d !== null && d.person === null ? <Note tone="t-warn" icon="circle-alert">{t("notice.unknown")}</Note> : null}
      {d?.person != null ? (
        <>
          <p>{rich("notice.isWho", { name: <Link view="member" rest={String(d.person["id"])}><bdi>{str(d.person["name"])}</bdi></Link> })}</p>
          <Choices legend={t("notice.which")}>
            {d.orders.map(({ o, name }) => <Radio key={String(o["id"])} name="which" checked={picked === `order:${String(o["id"])}`} onChange={() => setPicked(`order:${String(o["id"])}`)} label={<><bdi>{name}</bdi> · <Mono>{f.money(num(o["total"]) ?? 0)}</Mono></>} sub={rich("notice.bought", { when: f.when(String(o["created_at"])) })} />)}
            {d.memberships.map((m) => <Radio key={String(m["id"])} name="which" checked={picked === `member:${String(m["id"])}`} onChange={() => setPicked(`member:${String(m["id"])}`)} label={<bdi>{str(d.plans.find((x) => x["id"] === m["plan_id"])?.["name"])}</bdi>} sub={rich("notice.joined", { when: f.when(String(m["joined_at"])) })} />)}
          </Choices>
          {d.orders.length + d.memberships.length === 0 ? <p className="sub">{t("notice.nothing")}</p> : null}
        </>
      ) : null}
      {order !== null ? (
        <div className="s-quote col" style={{ gap: 8 }}>
          {num(order.o["no_right"]) === 1 ? <p>{t("notice.noRight")}</p> : <p>{rich("notice.back", { amount: f.money(num(order.o["refund"]) ?? 0), used: num(order.o["classes_used"]) ?? 0, of: num(order.o["classes_sold"]) ?? 0 })}</p>}
          {order.o["state"] === "withdrawn" ? <p className="tiny">{t("notice.isTaken")}</p> : order.o["state"] === "paid" ? <Btn small icon="undo-2" busy={p.busy} onClick={() => void takeBack()}>{t("notice.take")}</Btn> : null}
          <p className="tiny">{t("notice.refund")}</p>
        </div>
      ) : picked?.startsWith("member:") === true && d?.person != null ? (
        <div className="s-quote col" style={{ gap: 8 }}><p>{t("notice.member")}</p><Btn small onClick={() => goStaff("member", String(d.person!["id"]))}>{t("notice.openRecord")}</Btn></div>
      ) : null}
      <TextArea label={t("notice.note")} hint={t("notes.hint")} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      <Problem error={p.error} />
    </Sheet>
  );
}
