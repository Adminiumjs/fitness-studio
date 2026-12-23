/** Locations with their rooms, the kinds of class, and where each reformer, bike or mat stands. A manager has their own locations' rooms; the rest is the owner's. */
import { useState } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Btn, Chip, Icon, IconBtn, Mono, Note } from "../../components/ui.tsx";
import { num, str, yes, type Row } from "../../data/rows.ts";
import { addDays } from "../../i18n/format.ts";
import { classIcon } from "../../components/icons.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { firstName, houseOf, lacksAges, nameIn, setting, todayOf, type House } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Cols, Facts, None, Panel, Pending, Stack, Table, Tabs } from "../../staff/parts.tsx";
import type { StaffPort } from "../../staff/port.ts";
import { useRead } from "../../staff/read.ts";
import { goStaff, useStaff } from "../../staff/state.ts";
import { KindSheet } from "./places/KindSheet.tsx";
import { LocationSheet } from "./places/LocationSheet.tsx";
import { KIND_RULES, OWN_RULES } from "./places/OwnRules.tsx";
import { RoomSheet } from "./places/RoomSheet.tsx";
import { SpotEditor } from "./places/SpotEditor.tsx";
import { WhoWorksHere } from "./settings/SignIns.tsx";
import { dayName } from "./Timetable.tsx";

const TABS = ["locations", "kinds", "spots"] as const;
type Tab = (typeof TABS)[number];
export interface Setup { house: House; spots: Row[]; blocks: Row[]; devices: Row[]; teachers: Row[]; drops: Row[]; groups: Row[]; packs: Row[] }

export const setupOf = async (port: StaffPort): Promise<Setup> => {
  const [house, spots, blocks, devices, teachers, drops, groups, packs] = await Promise.all([houseOf(port), port.rows("spots"), port.rows("spot_blocks"), port.rows("devices"), port.rows("class_type_instructors"), port.rows("drop_ins"), port.rows("class_groups"), port.rows("pack_products")]);
  return { house, spots, blocks, devices, teachers, drops, groups: groups.sort((a, b) => (num(a["position"]) ?? 0) - (num(b["position"]) ?? 0)), packs };
};
/** A spot that can't be used today, or later: its block, or null. */
export const blockOf = (blocks: Row[], spot: string, today: string): Row | null => blocks.filter((b) => String(b["spot_id"]) === spot && (b["until_on"] == null || String(b["until_on"]).slice(0, 10) >= today)).sort((a, b) => String(a["from_on"]).localeCompare(String(b["from_on"])))[0] ?? null;
export const spotOrder = (a: Row, b: Row): number => (num(a["number"]) ?? 0) - (num(b["number"]) ?? 0);

type Open = { location: Row | null } | { room: Row | null } | { kind: Row | null } | null;

export default function Places({ port, rest }: ScreenProps) {
  const { t } = useI18n();
  const { places, place } = useStaff((s) => s);
  const tab: Tab = TABS.find((x) => x === rest) ?? "locations";
  const [open, setOpen] = useState<Open>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const read = useRead(() => setupOf(port), [port]);
  const d = read.status === "ready" ? read.value : null;
  const mine = new Set(places.map((p) => p.id));
  const here = (id: unknown) => (place === null ? mine.has(String(id)) : id === place);
  const rooms = d === null ? [] : [...d.house.rooms.values()].filter((r) => here(r["location_id"]));
  const picked = rooms.filter((r) => yes(r["pick_spot"]));
  const room = rooms.find((r) => String(r["id"]) === roomId) ?? picked[0] ?? null;
  const close = () => setOpen(null);
  return (
    <Page title={t("places.title")}>
      <Tabs label={t("places.title")} value={tab} onChange={(k) => goStaff("places", k === "locations" ? null : k)} tabs={TABS.map((k) => ({ key: k, label: t(`places.${k}`) }))} />
      <Pending read={read} />
      {d === null ? null : tab === "locations" ? <Locations port={port} d={d} rooms={rooms} here={here} onOpen={setOpen} onSpots={(id) => { setRoomId(id); goStaff("places", "spots"); }} /> : tab === "kinds" ? <Kinds port={port} d={d} onOpen={(kind) => setOpen({ kind })} /> : room === null ? <Panel title={t("places.spots")}><p className="sub">{t("spots.noRoom")}</p></Panel> : <SpotEditor key={String(room["id"])} port={port} d={d} room={room} rooms={picked} onRoom={setRoomId} />}
      {d !== null && open !== null && "location" in open ? <LocationSheet port={port} house={d.house} location={open.location} onClose={close} /> : null}
      {d !== null && open !== null && "room" in open ? <RoomSheet port={port} d={d} room={open.room} onClose={close} /> : null}
      {d !== null && open !== null && "kind" in open ? <KindSheet port={port} d={d} kind={open.kind} onClose={close} /> : null}
    </Page>
  );
}

function Locations({ port, d, rooms, here, onOpen, onSpots }: { port: StaffPort; d: Setup; rooms: Row[]; here: (id: unknown) => boolean; onOpen: (open: Open) => void; onSpots: (room: string) => void }) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const { house } = d;
  const locations = [...house.places.values()].filter((l) => here(l["id"]));
  const [on, setOn] = useState<string | null>(null);
  const shown = locations.find((l) => String(l["id"]) === on) ?? locations[0];
  const s = house.settings;
  const owner = port.me().can("locations", "create");
  const own = (row: Row) => OWN_RULES.some((c) => num(row[c]) !== null);
  const rule = (column: (typeof OWN_RULES)[number]) => num(shown?.[column]) ?? setting(house, column);
  return (
    <Cols wide="1.6fr 1fr">
      <Stack>
        <Panel title={t("places.locationsOnly")} right={owner ? <Btn small icon="plus" onClick={() => onOpen({ location: null })}>{t("location.add")}</Btn> : undefined}>
          <Table label={t("places.locationsOnly")} rows={locations} rowKey={(l) => String(l["id"])} columns={[
            { head: t("location.one"), main: true, cell: (l) => <><button type="button" className="link s-plain" aria-pressed={l === shown} onClick={() => setOn(String(l["id"]))}><bdi>{str(l["name"])}</bdi></button>{yes(l["active"]) ? null : <> <Chip>{t("location.closed")}</Chip></>}</> },
            { head: t("location.address"), cell: (l) => <bdi>{str(l["address"]) ?? <None />}</bdi> },
            { head: t("location.reach"), cell: (l) => <><Mono>{str(l["phone"]) ?? ""}</Mono><span className="tiny" style={{ display: "block", overflowWrap: "anywhere" }}>{str(l["email"])}</span></> },
            { head: t("location.rules"), cell: (l) => <Chip tone={own(l) ? "t-info" : "t-n"}>{t(own(l) ? "rule.own" : "rule.studio")}</Chip> },
            { head: t("location.tablet"), cell: (l) => { const has = yes(s["kiosk_on"]) && d.devices.some((x) => x["location_id"] === l["id"] && yes(x["active"])); return <Chip tone={has ? "t-pos" : "t-n"}>{t(has ? "s.on" : "s.off")}</Chip>; } },
            { head: "", cell: (l) => <IconBtn small kind="quiet" icon="pencil" label={t("s.edit", { name: str(l["name"]) ?? "" })} onClick={() => onOpen({ location: l })} /> },
          ]} />
          <p className="tiny">{str(s["legal_name"]) === null ? null : <>{t("places.oneFirm", { name: str(s["legal_name"])! })} </>}{t("places.oneClock", { zone: port.zone() })}</p>
        </Panel>
        <Panel title={t("places.rooms")} right={<Btn small icon="plus" onClick={() => onOpen({ room: null })}>{t("room.add")}</Btn>}>
          <Table label={t("places.rooms")} rows={rooms} rowKey={(r) => String(r["id"])} columns={[
            { head: t("s.room"), main: true, cell: (r) => <><b><bdi>{str(r["name"])}</bdi></b>{yes(r["active"]) ? null : <> <Chip>{t("s.notInUse")}</Chip></>}</> },
            { head: t("location.one"), cell: (r) => nameIn(house.places, String(r["location_id"])) },
            { head: t("room.placesLabel"), figure: true, cell: (r) => num(r["places"]) },
            { head: t("s.spots"), cell: (r) => {
              const own_ = d.spots.filter((x) => x["room_id"] === r["id"] && yes(x["active"])).sort(spotOrder);
              if (!yes(r["pick_spot"])) return <span className="tiny">{t("room.noSpots")}</span>;
              const out = own_.map((x) => ({ x, b: blockOf(d.blocks, String(x["id"]), todayOf(port)) })).filter((o) => o.b !== null);
              return <>{own_.length === 0 ? <span className="tiny">{t("room.spotsMissing")}</span> : <Mono>{`${str(own_[0]!["name"]) ?? ""}–${str(own_.at(-1)!["name"]) ?? ""}`}</Mono>}{out.map(({ x, b }) => <span key={String(x["id"])} className="tiny" style={{ display: "block" }}>{b!["until_on"] == null ? t("spots.outOpen", { name: str(x["name"]) ?? "" }) : t("spots.out", { name: str(x["name"]) ?? "", day: f.day(addDays(String(b!["until_on"]).slice(0, 10), 1)) })}</span>)}</>;
            } },
            { head: "", cell: (r) => <span className="row" style={{ gap: 6 }}>{yes(r["pick_spot"]) ? <Btn small icon="layout-grid" onClick={() => onSpots(String(r["id"]))}>{t("room.editSpots")}</Btn> : null}<IconBtn small kind="quiet" icon="pencil" label={t("s.edit", { name: str(r["name"]) ?? "" })} onClick={() => onOpen({ room: r })} /></span> },
          ]} />
        </Panel>
      </Stack>
      {shown === undefined ? null : (
        <Stack>
          <Panel title={<><bdi>{str(shown["name"])}</bdi> · {t("location.rules")}</>} right={<Chip>{t(own(shown) ? "rule.own" : "rule.studio")}</Chip>}>
            <Facts rows={[
              [t("rule.cancel_hours"), rich("rule.hoursBefore", { n: rule("cancel_hours") })],
              [t("rule.list_cutoff_hours"), rich("rule.hoursBefore", { n: rule("list_cutoff_hours") })],
              [t("rule.claim"), rich("rule.minutes", { n: setting(house, "claim_minutes") })],
              [t("rule.opens"), num(shown["open_days"]) !== null || s["opening"] !== "weekly" ? rich("rule.daysAhead", { n: rule("open_days") }) : rich("rule.weekly", { day: <span>{dayName(locale, String(s["release_day"]))}</span>, time: str(s["release_time"]) ?? "00:00", n: setting(house, "members_earlier_hours") })],
              [t("rule.fee"), num(s["fee_applies"]) === 1 ? rich("rule.feeOn", { amount: f.money(num(s["fee_amount"]) ?? 0) }) : t("s.off")],
            ]} />
            <p className="tiny">{t("rule.order")}</p>
          </Panel>
          {owner ? <WhoWorksHere key={String(shown["id"])} port={port} location={shown} /> : null}
          <Panel title={t("location.seen")}>
            <div className="s-quote col" style={{ gap: 4 }}>
              <b><bdi>{str(shown["name"])}</bdi></b>
              {[str(shown["address"]), str(shown["directions"])].map((x) => (x === null ? null : <span key={x} className="tiny" dir="auto">{x}</span>))}
              <span className="tiny"><Mono>{str(shown["phone"]) ?? ""}</Mono> {str(shown["email"])}</span>
            </div>
          </Panel>
        </Stack>
      )}
    </Cols>
  );
}

function Kinds({ port, d, onOpen }: { port: StaffPort; d: Setup; onOpen: (kind: Row | null) => void }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const edits = port.me().can("class_types", "update");
  const own = (k: Row) => {
    const out: string[] = [];
    if ((num(k["kept_for_walk_ins"]) ?? 0) > 0) out.push(t("kind.kept", { n: num(k["kept_for_walk_ins"])! }));
    if (!yes(k["list_on"])) out.push(t("kind.noList"));
    if (num(k["age_from"]) !== null || num(k["age_to"]) !== null) out.push(t("kind.ages", { from: num(k["age_from"]) ?? 0, to: num(k["age_to"]) ?? 99 }));
    if (num(k["places"]) !== null) out.push(t("room.places", { n: num(k["places"])! }));
    for (const c of KIND_RULES) if (num(k[c]) !== null) out.push(`${t(`rule.${c}`)}: ${String(num(k[c]))}`);
    return out;
  };
  return (
    <Panel title={t("places.kinds")} right={edits ? <Btn small icon="plus" onClick={() => onOpen(null)}>{t("kind.add")}</Btn> : undefined}>
      <Table label={t("places.kinds")} rows={[...d.house.types.values()]} rowKey={(k) => String(k["id"])} columns={[
        { head: t("kind.one"), main: true, cell: (k) => <span className="row" style={{ gap: 8 }}><Icon name={classIcon(str(k["icon"]))} style={{ color: "var(--accent)" }} /><b><bdi>{str(k["name"])}</bdi></b>{yes(k["active"]) ? null : <Chip>{t("s.notInUse")}</Chip>}</span> },
        { head: t("kind.booked"), cell: (k) => <span className="row wrap" style={{ gap: 4 }}><Chip tone={k["kind"] === "class" ? "t-n" : "t-acc"}>{t(k["kind"] === "kids" ? "kind.kids" : k["kind"] === "private" ? "kind.private" : "kind.class")}</Chip>{lacksAges(k) ? <Chip tone="t-warn">{t("kind.noAges")}</Chip> : null}</span> },
        { head: t("kind.level"), cell: (k) => <bdi>{str(k["level"]) ?? <None />}</bdi> },
        { head: t("kind.min"), figure: true, cell: (k) => num(k["minutes"]) },
        { head: t("kind.price"), figure: true, cell: (k) => { const p = num(d.drops.find((x) => x["id"] === k["drop_in_id"])?.["price"]); return p === null ? <None /> : f.money(p); } },
        { head: t("kind.ownRules"), cell: (k) => { const list = own(k); return list.length === 0 ? <span className="tiny">{t("rule.studio")}</span> : <span className="row wrap" style={{ gap: 4 }}>{list.map((x) => <Chip key={x} tone="t-info">{x}</Chip>)}</span>; } },
        { head: t("kind.teachers"), cell: (k) => { const who = d.teachers.filter((x) => x["class_type_id"] === k["id"]).map((x) => firstName(nameIn(d.house.teachers, String(x["instructor_id"])))).filter((x) => x !== ""); return who.length === 0 ? <Chip tone="t-warn">{t("weekly.nobody")}</Chip> : <bdi>{who.join(", ")}</bdi>; } },
        ...(edits ? [{ head: "", cell: (k: Row) => <IconBtn small kind="quiet" icon="pencil" label={t("s.edit", { name: str(k["name"]) ?? "" })} onClick={() => onOpen(k)} /> }] : []),
      ]} />
      <p className="tiny">{t("kind.offPublic")}</p>
      {edits ? null : <Note tone="t-n" icon="lock">{rich("kind.ownerOnly", {})}</Note>}
    </Panel>
  );
}
