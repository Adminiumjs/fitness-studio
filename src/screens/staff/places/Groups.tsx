/** The groups of classes a pack can be for, made, renamed and deleted inside the sheet that needs one: a class, a pack, a plan. */
import { useEffect, useRef, useState } from "react";

import { Btn, Check, IconBtn, Note, TextField } from "../../../components/ui.tsx";
import { str, type Row } from "../../../data/rows.ts";
import { useI18n, type T } from "../../../i18n/index.tsx";
import { kindsIn, moved, packsFor, type Clash } from "../../../staff/groups.ts";
import { Item, Problem } from "../../../staff/parts.tsx";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";

export const clashWords = (t: T, c: Clash): string => t(c.why === "two" ? "group.two" : "group.both", { title: c.kind, a: c.groups[0] ?? "", b: c.groups[1] ?? "" });
const namesOf = (rows: readonly Row[]) => rows.map((r) => str(r["name"]) ?? "").join(", ");

/** The class whose own sheet this is: its groups are ticked and saved there, so here it is only shown. */
type Own = { id: string | null; name: string; groups: string[] };

/** `onMade` hears of a new one and its classes. */
export function Groups({ port, groups, kinds, packs, own, open: first = false, onMade }: { port: StaffPort; groups: Row[]; kinds: Row[]; packs: Row[]; own?: Own; open?: boolean; onMade?: (id: string, kinds: string[]) => void }) {
  const { t } = useI18n();
  const p = usePress();
  const [shown, setShown] = useState(first);
  const [at, setAt] = useState<{ form: Row | null } | { ask: Row } | null>(null);
  const add = useRef<HTMLButtonElement>(null);
  // What was open is gone after a save: the keyboard goes back to where the list begins, never nowhere.
  const done = () => { setAt(null); p.clear(); requestAnimationFrame(() => add.current?.focus()); };
  const others = kinds.filter((k) => own === undefined || String(k["id"]) !== own.id);
  const usedBy = (g: Row) => [packsFor(packs, String(g["id"])), kindsIn(kinds, String(g["id"]))] as const;
  const remove = (g: Row) => p.press(() => port.remove("class_groups", String(g["id"]))).then((ok) => { if (ok) { tell(t("group.gone", { name: str(g["name"]) ?? "" })); done(); } });
  const ask = (g: Row) => {
    const name = str(g["name"]) ?? "";
    const [inPacks, inKinds] = usedBy(g);
    const used = inPacks.length + inKinds.length > 0;
    // Classes that were held and packs that were sold keep its name, whatever is set now.
    const said = p.error as { code?: unknown; status?: unknown } | null;
    const kept = said?.code === "REFERENCED" || said?.status === 409;
    return (
      <div className="col s-quote" role="group" aria-label={t("group.delete", { name })} style={{ gap: 10 }}>
        {used ? (
          <Note tone="t-warn" icon="circle-alert" alert>
            {t("group.used", { name })}
            {inPacks.length > 0 ? <div>{t("group.usedPacks", { names: namesOf(inPacks) })}</div> : null}
            {inKinds.length > 0 ? <div>{t("group.usedKinds", { names: namesOf(inKinds) })}</div> : null}
          </Note>
        ) : kept ? <Note tone="t-warn" icon="circle-alert" alert>{t("group.kept", { name })}</Note> : <><b>{t("group.ask", { name })}</b><Problem error={p.error} /></>}
        <div className="row wrap" style={{ justifyContent: "flex-end" }}>
          <Btn small kind="quiet" onClick={done}>{t(used || kept ? "common.close" : "group.keep")}</Btn>
          {used || kept ? null : <Btn small kind="danger" busy={p.busy} onClick={() => void remove(g)}>{t("group.yes")}</Btn>}
        </div>
      </div>
    );
  };
  if (!port.me().can("class_groups", "create")) return null;
  return (
    <section className="col" style={{ gap: 10 }} aria-label={t("group.title")}>
      <div className="row wrap">
        <Btn small icon="layers" aria-expanded={shown} onClick={() => { setShown(!shown); setAt(null); }}>{t("group.title")}</Btn>
        {shown ? <button ref={add} type="button" className="btn btn-sm btn-q" onClick={() => { p.clear(); setAt({ form: null }); }}>{t("group.add")}</button> : null}
      </div>
      {!shown ? null : (
        <>
          <p className="tiny">{t("group.sub")}</p>
          {at !== null && "form" in at && at.form === null ? <GroupForm port={port} group={null} groups={groups} kinds={others} packs={packs} own={own} onDone={done} onMade={onMade} /> : null}
          {groups.length === 0 && at === null ? <p className="sub">{t("group.none")}</p> : null}
          <ul>
            {groups.map((g) => {
              const id = String(g["id"]);
              const name = str(g["name"]) ?? "";
              if (at !== null && "form" in at && at.form !== null && String(at.form["id"]) === id) return <li key={id}><GroupForm port={port} group={g} groups={groups} kinds={others} packs={packs} own={own} onDone={done} /></li>;
              if (at !== null && "ask" in at && String(at.ask["id"]) === id) return <li key={id}>{ask(g)}</li>;
              const inside = [...kindsIn(others, id), ...(own !== undefined && own.name !== "" && own.groups.includes(id) ? [{ name: own.name }] : [])];
              return (
                <Item
                  key={id} icon="layers" title={<bdi>{name}</bdi>} sub={inside.length === 0 ? t("group.empty") : <bdi>{namesOf(inside)}</bdi>}
                  action={
                    <span className="row" style={{ gap: 4 }}>
                      <IconBtn small kind="quiet" icon="pencil" label={t("s.edit", { name })} onClick={() => { p.clear(); setAt({ form: g }); }} />
                      <IconBtn small kind="quiet" icon="trash-2" label={t("group.delete", { name })} onClick={() => { p.clear(); setAt({ ask: g }); }} />
                    </span>
                  }
                />
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function GroupForm({ port, group, groups, kinds, packs, own, onDone, onMade }: { port: StaffPort; group: Row | null; groups: Row[]; kinds: Row[]; packs: Row[]; own: Own | undefined; onDone: () => void; onMade?: ((id: string, kinds: string[]) => void) | undefined }) {
  const { t } = useI18n();
  const p = usePress();
  const box = useRef<HTMLDivElement>(null);
  const id = group === null ? null : String(group["id"]);
  const [name, setName] = useState(str(group?.["name"]) ?? "");
  const [inside, setInside] = useState(() => new Set(id === null ? [] : kindsIn(kinds, id).map((k) => String(k["id"]))));
  useEffect(() => box.current?.querySelector("input")?.focus(), []);
  const plan = moved(id, name.trim(), inside, kinds, packs, groups);
  const twice = groups.some((g) => String(g["id"]) !== id && (str(g["name"]) ?? "").trim().toLowerCase() === name.trim().toLowerCase());
  const save = () => p.press(async () => {
    if ("why" in plan) return;
    const key = id === null ? String((await port.create("class_groups", { name: name.trim(), position: groups.length }))["id"]) : id;
    if (group !== null && name.trim() !== str(group["name"])) await port.update("class_groups", key, { name: name.trim() });
    for (const x of plan.drop) await port.update("class_types", x.kind, { [x.slot]: null });
    for (const k of plan.add) await port.update("class_types", k, { [plan.slot]: key });
    if (id === null) onMade?.(key, [...inside]);
  }).then((ok) => { if (ok) { tell(t("s.saved")); onDone(); } });
  return (
    <div ref={box} className="col s-quote" role="group" aria-label={group === null ? t("group.add") : (str(group["name"]) ?? "")} style={{ gap: 10 }}>
      <TextField label={t("group.name")} value={name} maxLength={60} error={name.trim() !== "" && twice ? t("err.twice") : undefined} onChange={(e) => setName(e.target.value)} />
      {kinds.length === 0 && own === undefined ? null : (
        <fieldset className="col" style={{ gap: 8 }}>
          <legend className="lbl" style={{ marginBottom: 6 }}>{t("group.inside")}</legend>
          {own === undefined || own.name === "" ? null : <Check disabled checked={id === null || own.groups.includes(id)} onChange={() => undefined} label={<bdi>{own.name}</bdi>} sub={t("group.own")} />}
          {kinds.map((k) => { const key = String(k["id"]); return <Check key={key} checked={inside.has(key)} onChange={(on) => setInside((now) => { const next = new Set(now); if (on) next.add(key); else next.delete(key); return next; })} label={<bdi>{str(k["name"])}</bdi>} />; })}
        </fieldset>
      )}
      {"why" in plan ? <Note tone="t-warn" icon="circle-alert" live>{clashWords(t, plan)}</Note> : null}
      {id !== null && packsFor(packs, id).length > 0 ? <p className="tiny">{t("group.sold")}</p> : null}
      <Problem error={p.error} />
      <div className="row wrap" style={{ justifyContent: "flex-end" }}>
        <Btn small kind="quiet" onClick={onDone}>{t("s.cancel")}</Btn>
        <Btn small kind="primary" busy={p.busy} disabled={name.trim() === "" || twice || "why" in plan} onClick={() => void save()}>{t("group.save")}</Btn>
      </div>
    </div>
  );
}
