/**
 * Requests to end a contract for a serious reason, for the owner alone: the words of whoever asks, the proof while there is
 * one, and the decision. The reason is shown here and nowhere else; the proof is deleted with the decision.
 */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Chip, Icon, Mono, Note, Radio } from "../../../components/ui.tsx";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import type { SeriousRequest } from "../../../staff/desk.ts";
import { rowsFor } from "../../../staff/facts.ts";
import { Page } from "../../../staff/Frame.tsx";
import { Choices, Facts, Item, Link, Panel, Pending, Problem, TextArea, Waits } from "../../../staff/parts.tsx";
import { membershipOf, type Membership } from "../../../staff/people.ts";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress, useRead } from "../../../staff/read.ts";
import { goStaff, tell } from "../../../staff/state.ts";
import { str } from "../../../data/rows.ts";

interface Asked { request: SeriousRequest; membership: Membership | null; person: string; name: string }

export function Requests({ port }: { port: StaffPort }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [open, setOpen] = useState<Asked | null>(null);
  const read = useRead(async () => {
    const requests = await port.desk.requests();
    const [rows, plans] = await Promise.all([rowsFor(port, "memberships", "id", requests.map((r) => r.member)), port.rows("membership_plans")]);
    const people = await rowsFor(port, "people", "id", rows.map((m) => String(m["person_id"])));
    const byPlan = new Map(plans.map((p) => [String(p["id"]), p]));
    return requests.map((request): Asked => {
      const row = rows.find((m) => String(m["id"]) === request.member);
      const person = String(row?.["person_id"] ?? "");
      return { request, membership: row === undefined ? null : membershipOf(row, byPlan, f.dayOf), person, name: str(people.find((p) => String(p["id"]) === person)?.["name"]) ?? "" };
    });
  }, [port]);
  const all = read.status === "ready" ? read.value : [];
  const waiting = all.filter((a) => a.request.state === "open");
  const decided = all.filter((a) => a.request.state !== "open");
  const line = (a: Asked, action: boolean) => (
    <Item key={a.request.id} icon="file-text" tone="var(--info)" title={<><bdi>{a.name}</bdi> · <bdi>{a.membership?.plan}</bdi></>} sub={rich("ask.received", { when: f.when(a.request.receivedAt) })} action={action ? <Btn small kind="primary" onClick={() => setOpen(a)}>{t("ask.read")}</Btn> : <Chip tone={a.request.state === "accepted" ? "t-pos" : "t-n"}>{t(a.request.state === "accepted" ? "ask.accepted" : "ask.refused")}</Chip>} />
  );
  return (
    <Page title={t("ask.title")} sub={t("ask.sub")} actions={<Btn small icon="chevron-left" onClick={() => goStaff("members")}>{t("staffnav.members")}</Btn>}>
      <Pending read={read} />
      {read.status === "ready" ? (
        <>
          <Panel title={t("ask.waiting")}>{waiting.length === 0 ? <p className="sub">{t("ask.none")}</p> : <ul>{waiting.map((a) => line(a, true))}</ul>}</Panel>
          {decided.length > 0 ? <Panel title={t("ask.decided")}><ul>{decided.map((a) => line(a, false))}</ul></Panel> : null}
        </>
      ) : null}
      {open !== null ? <Decide port={port} asked={open} onClose={() => setOpen(null)} /> : null}
    </Page>
  );
}

function Decide({ port, asked: { request: r, membership: m, name, person }, onClose }: { port: StaffPort; asked: Asked; onClose: () => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const p = usePress();
  const [refusing, setRefusing] = useState(false);
  const [end, setEnd] = useState<"now" | "asked">(r.wishedOn === null ? "now" : "asked");
  const [note, setNote] = useState("");
  const proof = useRead(() => port.desk.proof(r.id), [port, r.id]);
  const decide = (what: Parameters<StaffPort["desk"]["decide"]>[1]) => p.press(() => port.desk.decide(r.id, what)).then((ok) => { if (ok) { tell(t(what.accept ? "ask.didAccept" : "ask.didRefuse")); onClose(); } });
  const look = () => p.press(async () => {
    if (proof.status !== "ready" || proof.value === null) return;
    const url = URL.createObjectURL(await proof.value.open());
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });
  if (refusing)
    return (
      <Sheet title={t("ask.refuse")} onClose={onClose} foot={<><Btn kind="quiet" onClick={() => setRefusing(false)}>{t("s.back")}</Btn><Btn kind="danger" busy={p.busy} disabled={note.trim() === ""} onClick={() => void decide({ accept: false, note: note.trim() })}>{t("ask.refuseDo")}</Btn></>}>
        <p>{r.fallbackAt === null ? t("ask.refuseSub") : rich("ask.refuseEnds", { day: f.dayYear(r.fallbackAt) })}</p>
        <TextArea label={t("ask.words")} hint={t("ask.wordsHint", { name })} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        <Problem error={p.error} />
      </Sheet>
    );
  return (
    <Sheet title={t("ask.one")} onClose={onClose} foot={<><Btn kind="danger" onClick={() => setRefusing(true)}>{t("ask.refuse")}</Btn><Btn kind="primary" icon="check" busy={p.busy} onClick={() => void decide({ accept: true, end })}>{end === "asked" && r.wishedOn !== null ? t("ask.acceptOn", { day: f.day(r.wishedOn) }) : t("ask.accept")}</Btn></>}>
      <Facts rows={[
        [t("ask.from"), <Link key="p" view="member" rest={person}><bdi>{name}</bdi></Link>],
        [t("way.membership"), <span key="m"><bdi>{m?.plan}</bdi>{m?.minimumEnds == null ? null : <> · {rich("mship.minimum", { day: f.date(m.minimumEnds) })}</>}</span>],
        [t("ask.receivedAt"), <Mono key="r">{f.when(r.receivedAt)}</Mono>],
        [t("ask.via"), t(r.viaPage ? "ask.viaPage" : "ask.viaLetter")],
        ...(r.wishedOn === null ? [] : [[t("ask.wished"), <Mono key="w">{f.dayYear(r.wishedOn)}</Mono>] as [React.ReactNode, React.ReactNode]]),
      ]} />
      <section className="col" style={{ gap: 6 }}>
        <span className="lbl row" style={{ gap: 8 }}>{t("ask.reason")} <Chip icon="lock">{t("ask.ownerOnly")}</Chip></span>
        <blockquote className="s-quote" dir="auto">{r.reason ?? t("ask.noReason")}</blockquote>
      </section>
      <section className="col" style={{ gap: 6 }}>
        <span className="lbl row" style={{ gap: 8 }}>{t("ask.proof")} <Chip icon="lock">{t("ask.ownerOnly")}</Chip></span>
        {proof.status === "waiting" ? <Waits door="proof" /> : proof.status !== "ready" ? <Pending read={proof} /> : proof.value === null ? <p className="sub">{t("ask.noProof")}</p> : (
          <>
            <div className="s-quote row"><Icon name="file-text" size={20} style={{ color: "var(--accent)" }} /><span className="grow"><b>{proof.value.name === null ? t("ask.oneFile") : <bdi>{proof.value.name}</bdi>}</b>{proof.value.at === null ? null : <span className="tiny" style={{ display: "block" }}>{rich("ask.uploaded", { when: f.when(proof.value.at) })}</span>}</span><Btn small icon="external-link" busy={p.busy} onClick={() => void look()}>{t("s.open")}</Btn></div>
            <p className="tiny">{rich("ask.closes", { when: f.when(proof.value.closesAt) })}</p>
            <Note tone="t-warn" icon="trash-2">{rich("ask.deleted")}</Note>
          </>
        )}
      </section>
      {r.wishedOn !== null ? (
        <Choices legend={t("ask.when")}>
          <Radio name="end" checked={end === "asked"} onChange={() => setEnd("asked")} label={rich("ask.onAsked", { day: f.dayYear(r.wishedOn) })} />
          <Radio name="end" checked={end === "now"} onChange={() => setEnd("now")} label={t("ask.now")} />
        </Choices>
      ) : null}
      <Problem error={p.error} />
    </Sheet>
  );
}
