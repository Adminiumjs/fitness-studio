/**
 * Who signs in as whom. A sign-in is made in Adminium; here the owner says which location it works at, which instructor it
 * is and which tablet it stands on, by name. Adminium lists nobody who could not open what they are listed on, so somebody
 * who has not signed in yet, or has no second factor, is named and can't be picked.
 */
import { useState } from "react";

import { Btn, IconBtn } from "../../../components/ui.tsx";
import { str, type Row } from "../../../data/rows.ts";
import type { MessageKey } from "../../../i18n/en.ts";
import { useI18n } from "../../../i18n/index.tsx";
import type { SignIn } from "../../../staff/desk.ts";
import { firstName } from "../../../staff/facts.ts";
import { Ask, Item, Panel, Pending, Problem, Select } from "../../../staff/parts.tsx";
import type { StaffPort, StaffRole } from "../../../staff/port.ts";
import { usePress, useRead } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";

/** The roles that work at a location; an instructor reaches their own classes and is not listed at one. */
const AT_A_LOCATION: readonly StaffRole[] = ["manager", "desk", "kiosk"];
const roleAt = (one: SignIn): StaffRole | undefined => AT_A_LOCATION.find((r) => one.roles.includes(r));

/** One sign-in, picked from those that may hold it. `taken`: held by somebody else already. */
export function SignInSelect({ list, roles, taken = [], value, onChange }: { list: readonly SignIn[]; roles: readonly StaffRole[]; taken?: readonly string[]; value: string; onChange: (id: string) => void }) {
  const { t } = useI18n();
  const fit = list.filter((x) => x.roles.some((r) => roles.includes(r)) && !taken.includes(x.id));
  const free = fit.filter((x) => x.ready || x.id === value);
  const waiting = fit.filter((x) => !x.ready && !x.sample && x.id !== value);
  const gone = value !== "" && !free.some((x) => x.id === value) ? [{ value, label: t("works.unknown") }] : [];
  return (
    <div className="col" style={{ gap: 6 }}>
      <Select label={t("works.signsIn")} value={value} options={[{ value: "", label: t("works.noSignIn") }, ...gone, ...free.map((x) => ({ value: x.id, label: x.email === "" ? x.name : `${x.name} · ${x.email}` }))]} onChange={onChange} />
      {waiting.length === 0 ? null : <p className="tiny">{t(roles.includes("kiosk") && roles.length === 1 ? "works.tabletNotReady" : "works.notReady", { names: waiting.map((x) => x.name).join(", ") })}</p>}
    </div>
  );
}

/** A tablet's sign-in is listed at its location too: that is what lets it read the classes there. */
export async function signInTablet(port: StaffPort, device: string, location: string, user: string | null): Promise<void> {
  if (user !== null) await listAt(port, location, user, "kiosk");
  await port.update("devices", device, { user_id: user });
}
async function listAt(port: StaffPort, location: string, user: string, as: StaffRole): Promise<void> {
  const there = await port.rows("location_staff", { where: [{ column: "location_id", op: "eq", value: location }, { column: "user_id", op: "eq", value: user }] });
  if (there.length === 0) await port.create("location_staff", { location_id: location, user_id: user, as });
}

/** Who works at one location: its manager, its front desk, its tablets. The owner's to say. */
export function WhoWorksHere({ port, location }: { port: StaffPort; location: Row }) {
  const { t } = useI18n();
  const id = String(location["id"]);
  const read = useRead(async () => {
    const [staff, all] = await Promise.all([port.rows("location_staff", { where: [{ column: "location_id", op: "eq", value: id }] }), port.desk.signIns()]);
    return { staff, all };
  }, [port, id]);
  const p = usePress();
  const [open, setOpen] = useState<"add" | { off: Row } | null>(null);
  const [who, setWho] = useState("");
  const close = () => { setOpen(null); setWho(""); p.clear(); };
  if (read.status !== "ready") return <Panel title={t("works.title")}><Pending read={read} /></Panel>;
  const { staff, all } = read.value;
  if (all === null) return null;
  const of = (row: Row) => all.find((x) => x.id === String(row["user_id"]));
  const named = (row: Row) => of(row)?.name ?? t("works.unknown");
  const picked = all.find((x) => x.id === who);
  const add = () => p.press(async () => listAt(port, id, who, roleAt(picked!)!)).then((ok) => { if (ok) { close(); tell(t("s.saved")); } });
  const off = (row: Row) => p.press(async () => port.remove("location_staff", String(row["id"]))).then((ok) => { if (ok) { close(); tell(t("s.saved")); } });
  return (
    <Panel title={t("works.title")} right={<Btn small icon="user-plus" onClick={() => setOpen("add")}>{t("works.add")}</Btn>}>
      {staff.length === 0 ? <p className="sub">{t("works.none")}</p> : (
        <ul>
          {staff.map((row) => <Item key={String(row["id"])} icon={row["as"] === "kiosk" ? "id-card" : "user-round"} title={<bdi>{named(row)}</bdi>} sub={t(`staff.role.${str(row["as"]) ?? "desk"}` as MessageKey)} action={<IconBtn small kind="quiet" icon="trash-2" label={t("works.offWho", { name: named(row) })} onClick={() => setOpen({ off: row })} />} />)}
        </ul>
      )}
      <p className="tiny">{t("works.how")}</p>
      {open === "add" ? (
        <Ask title={t("works.add")} yes={t("s.save")} no={t("s.cancel")} busy={p.busy} disabled={picked === undefined} error={p.error} onNo={close} onYes={() => void add()}>
          <SignInSelect list={all} roles={AT_A_LOCATION} taken={staff.map((r) => String(r["user_id"]))} value={who} onChange={setWho} />
          {picked === undefined ? null : <p className="tiny">{t(`staff.role.${roleAt(picked)!}` as MessageKey)}</p>}
        </Ask>
      ) : open !== null ? (
        <Ask title={t("works.offWho", { name: named(open.off) })} danger yes={t("works.off")} no={t("s.cancel")} busy={p.busy} error={p.error} onNo={close} onYes={() => void off(open.off)}>
          <p>{t("works.offSub", { name: firstName(named(open.off)) })}</p>
        </Ask>
      ) : <Problem error={p.error} />}
    </Panel>
  );
}
