/** The studio's figures: how full classes are, who stays, what was sold. No member is named or ranked, and a small group is said, not counted. */
import type { ReactNode } from "react";

import type { ScreenProps } from "../../app/staffScreens.ts";
import { Nothing } from "../../components/States.tsx";
import { Btn, Mono } from "../../components/ui.tsx";
import type { MessageKey } from "../../i18n/en.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { LAPSED_DAYS, nameIn, setting } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Cols, Facts, Kpi, Kpis, None, Panel, Pending, Table } from "../../staff/parts.tsx";
import { csvOf, FEW, figuresOf, recordsOf, small, type Figures, type Grid, type Records } from "../../staff/reports.ts";
import { useRead } from "../../staff/read.ts";
import { goStaff, staff, useStaff } from "../../staff/state.ts";
import { str } from "../../data/rows.ts";
import { DAYS, dayName } from "./Timetable.tsx";

/** More locations than this are drawn as one bar; the numbers below still tell them apart. */
const SHADES = ["var(--accent)", "var(--fg-subtle)", "var(--info)"];

export default function Reports({ port }: ScreenProps) {
  const { t, rich, locale } = useI18n();
  const f = useFormat();
  const { place, places } = useStaff((s) => s);
  const read = useRead(() => recordsOf(port), [port]);
  if (read.status !== "ready") return <Page title={t("staffnav.reports")}><Pending read={read} /></Page>;
  const r = read.value;
  if (r.classes.length === 0) return <Page title={t("staffnav.reports")}><Nothing title={t("figures.nothing")} action={<Btn small icon="calendar-days" onClick={() => goStaff("schedule")}>{t("staffnav.timetable")}</Btn>}>{t("figures.nothingSub")}</Nothing></Page>;
  const d = figuresOf(r, place, f.dayOf);
  const few = (n: number): ReactNode => (small(n) ? <span className="tiny" style={{ fontWeight: 600, fontFamily: "var(--font-sans, inherit)" }}>{t("figures.few", { n: FEW })}</span> : <Mono>{n}</Mono>);
  const said = (n: number): string | number => (small(n) ? t("figures.few", { n: FEW }) : n);
  const placeName = (id: string) => nameIn(r.house.places, id);
  const week = d.weeks.at(-2);
  const percent = (n: number) => new Intl.NumberFormat(locale.startsWith("ar") ? "ar-u-nu-latn" : locale, { style: "percent" }).format(n / 100);
  const rate = d.intro.sold === 0 ? 0 : Math.round((100 * d.intro.converted) / d.intro.sold);
  const money = (n: number): ReactNode => (n === 0 ? <None /> : f.money(n));
  const several = place === null && places.length > 1;
  const tooFew = (
    <Nothing title={place === null ? t("figures.tooFewAll") : t("figures.tooFew", { place: placeName(place) })} action={place !== null && places.length > 1 ? <Btn small onClick={() => staff.set({ place: null })}>{t("figures.seeAll")}</Btn> : undefined}>
      {t("figures.under", { n: FEW })}
    </Nothing>
  );
  const months = d.months.map((m) => f.month(`${m}-01`)) as [string, string];
  const save = () => {
    const name = place === null ? t("staff.allPlaces") : placeName(place);
    const rows: (string | number)[][] = [
      [t("staffnav.reports"), name, f.when(new Date(port.now()).toISOString())], [],
      [t("figures.weeks")], [t("figures.week"), ...(several ? places.map((p) => p.name) : []), t("figures.all")], ...d.weeks.map((w) => [w.week, ...(several ? places.map((p) => said(w.heads.get(p.id) ?? 0)) : []), said(w.total)]), [],
      [t("figures.fill")], ...d.fill.map((x) => [x.name, `${String(x.share)}%`]), [],
      [t("figures.slots")], ...d.grids.flatMap((g) => g.starts.flatMap((s) => DAYS.flatMap((day) => { const c = g.cells.get(`${day} ${s}`); return c === undefined ? [] : [[g.name, dayName(locale, day), s, c.title, c.share === null ? t("figures.new") : `${String(c.share)}%`]]; }))), [],
      [t("figures.intro")], [t("figures.sold"), said(d.intro.sold)], [t("figures.converted"), said(d.intro.converted)], [],
      [t("figures.missed")], [t("figures.noShows"), said(d.missed.noShow)], [t("figures.late"), said(d.missed.late)], [],
      [t("figures.failed")], [t("figures.came"), said(d.failed.came)], [t("figures.pastDue"), said(d.failed.late)], [],
      [t("figures.retention")], [t("figures.month"), t("figures.active"), t("figures.fresh"), t("figures.lapsed"), t("figures.ended")], ...d.retention.map((x) => [f.month(`${x.month}-01`), said(x.active), said(x.fresh), x.lapsed === null ? "" : said(x.lapsed), said(x.ended)]), [],
      [t("figures.money")], [t("figures.product"), ...months], ...d.money.map((x) => [t(`product.${x.product}`), ...x.amounts]), [t("lines.total"), ...d.total], [],
      ...(several ? [[t("figures.places")], ...d.byPlace.map((x) => [placeName(x.place), ...x.amounts])] : []),
    ];
    const url = URL.createObjectURL(new Blob([`\uFEFF${csvOf(rows)}`], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `${t("figures.file")}-${r.today}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  return (
    <Page title={t("staffnav.reports")} sub={rich("figures.sub", { when: f.when(new Date(port.now()).toISOString()) })} actions={<Btn small icon="download" onClick={save}>{t("figures.export")}</Btn>}>
      <Kpis>
        <Kpi label={rich("figures.checkedIn", { n: week?.week ?? 0 })} value={few(week?.total ?? 0)} />
        <Kpi label={t("figures.activeNow")} value={few(d.retention.at(-1)!.active)} />
        <Kpi label={t("figures.intro")} value={d.intro.sold === 0 ? "–" : small(d.intro.converted) ? few(d.intro.converted) : percent(rate)} />
        <Kpi label={t("figures.failed")} value={few(d.failed.came + d.failed.late)} />
      </Kpis>
      <Cols wide="1.3fr 1fr">
        <Weeks d={d} places={several ? places : []} few={few} until={f.when(new Date(port.now()).toISOString())} />
        <Panel title={t("figures.fill")}>
          {d.fill.length === 0 ? <p className="sub">{t("figures.nothing")}</p> : (
            <ul className="col" style={{ gap: 14 }}>
              {d.fill.map((x) => (
                <li key={x.id} className="row" style={{ gap: 10 }}>
                  <b style={{ width: 132, flexShrink: 0 }}><bdi>{x.name}</bdi></b>
                  <span className="bar grow" aria-hidden="true" style={{ height: 10 }}><span style={{ width: `${String(Math.min(100, x.share))}%` }} /></span>
                  <span className="m" style={{ width: 48, textAlign: "end" }}>{percent(x.share)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </Cols>
      {d.grids.length > 0 ? (
        <Panel title={t("figures.slots")}>
          <div className="s-heats">{d.grids.map((g) => <Heat key={g.id} grid={g} percent={percent} />)}</div>
          <p className="tiny">{rich("figures.slotsSub", { day: f.day(r.from) })}</p>
        </Panel>
      ) : null}
      <div className="s-thirds">
        <Panel title={t("figures.intro")}>
          {d.intro.sold === 0 ? <p className="sub">{t("figures.noIntro")}</p> : small(d.intro.converted) && place !== null ? tooFew : (
            <>
              <Facts rows={[[rich("figures.soldSince", { day: f.day(r.from) }), few(d.intro.sold)], [t("figures.converted"), few(d.intro.converted)], ...(small(d.intro.converted) || small(d.intro.sold) ? [] : [[t("figures.rate"), <Mono key="r">{percent(rate)}</Mono>] as [ReactNode, ReactNode]])]} />
              {several ? (
                <Table label={t("figures.intro")} rows={d.intro.byPlace} rowKey={(x) => x.place} columns={[{ head: t("s.location"), main: true, cell: (x) => placeName(x.place) }, { head: t("figures.sold"), cell: (x) => few(x.sold) }, { head: t("figures.converted"), cell: (x) => few(x.converted) }]} />
              ) : null}
            </>
          )}
          <p className="tiny">{t("figures.introSub")}</p>
        </Panel>
        <Panel title={t("figures.missed")}>
          {place !== null && d.missed.noShow + d.missed.late > 0 && d.missed.noShow < FEW && d.missed.late < FEW ? tooFew : <Facts rows={[[t("figures.noShows"), few(d.missed.noShow)], [t("figures.late"), few(d.missed.late)]]} />}
          <p className="tiny">{t("figures.missedSub", { month: months[1] })}</p>
        </Panel>
        <Panel title={t("figures.failed")}>
          {d.failed.came + d.failed.late === 0 ? <Nothing title={t("figures.noFailed")}>{t("figures.noFailedSub")}</Nothing> : (
            <>
              <Facts rows={[[t("figures.came"), few(d.failed.came)], ...(d.failed.came === 0 ? [] : [[t("fees.amount"), <Mono key="a">{f.money(d.failed.amount)}</Mono>] as [ReactNode, ReactNode]]), [t("figures.pastDue"), few(d.failed.late)]]} />
              <div><Btn small onClick={() => goStaff("members", "owes")}>{t("figures.whoOwes")}</Btn></div>
            </>
          )}
        </Panel>
      </div>
      <Cols wide="1fr 1fr">
        <Panel title={t("figures.retention")}>
          <Table label={t("figures.retention")} rows={d.retention} rowKey={(x) => x.month} columns={[
            { head: t("figures.month"), main: true, cell: (x) => f.month(`${x.month}-01`) }, { head: t("figures.active"), cell: (x) => few(x.active) }, { head: t("figures.fresh"), cell: (x) => few(x.fresh) }, { head: t("figures.lapsed"), cell: (x) => (x.lapsed === null ? <None /> : few(x.lapsed)) }, { head: t("figures.ended"), cell: (x) => few(x.ended) },
          ]} />
          <p className="tiny">{t("figures.retentionSub", { days: LAPSED_DAYS })}</p>
        </Panel>
        <Panel title={t("figures.money")}>
          <Table label={t("figures.money")} rows={[...d.money.map((x) => ({ key: x.product as string, name: t(`product.${x.product}` as MessageKey) as ReactNode, amounts: x.amounts })), { key: "total", name: <b>{t("lines.total")}</b>, amounts: d.total }]} rowKey={(x) => x.key} columns={[
            { head: t("figures.product"), main: true, cell: (x) => x.name }, ...months.map((m, i) => ({ head: i === 0 ? m : t("figures.soFar", { month: m }), figure: true, cell: (x: { amounts: [number, number] }) => money(x.amounts[i]!) })),
          ]} />
          <Back r={r} place={place} />
        </Panel>
      </Cols>
      {several ? (
        <Panel title={t("figures.places")}>
          <Table label={t("figures.places")} rows={d.byPlace} rowKey={(x) => x.place} columns={[{ head: t("s.location"), main: true, cell: (x) => placeName(x.place) }, ...months.map((m, i) => ({ head: i === 0 ? m : t("figures.soFar", { month: m }), figure: true, cell: (x: { amounts: [number, number] }) => money(x.amounts[i]!) }))]} />
          <p className="tiny">{t("figures.placesSub")}</p>
        </Panel>
      ) : null}
    </Page>
  );
}

/** What went back is in the figures already, each on its own day: said, so nobody looks for it. */
function Back({ r, place }: { r: Records; place: string | null }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const back = r.moved.filter((x) => x.amount < 0 && (place === null || x.place === place)).sort((a, b) => a.at.localeCompare(b.at));
  const vat = setting(r.house, "vat_rate");
  return (
    <p className="tiny">
      {back.length === 0 ? null : <>{t("figures.back")} {back.slice(0, 6).map((x, i) => <span key={i}>{i === 0 ? null : "; "}{rich(x.dispute ? "figures.backDebit" : "figures.backRefund", { amount: f.money(-x.amount), day: f.day(x.at) })}</span>)}. </>}
      {vat > 0 ? t("price.soldBy", { studio: str(r.house.settings["studio_name"]) ?? "", rate: vat }) : t("price.soldByNoTax", { studio: str(r.house.settings["studio_name"]) ?? "" })}
    </p>
  );
}

function Weeks({ d, places, few, until }: { d: Figures; places: { id: string; name: string }[]; few: (n: number) => ReactNode; until: string }) {
  const { t, rich } = useI18n();
  const most = Math.max(1, ...d.weeks.map((w) => w.total));
  const split = places.length > 0 && places.length <= SHADES.length;
  return (
    <Panel title={t("figures.weeks")}>
      <div className="s-bars" aria-hidden="true">
        {d.weeks.map((w) => (
          <div key={w.monday}>
            <span className="m tiny">{small(w.total) ? `<${String(FEW)}` : w.total}</span>
            <span className="s-stack" style={{ height: Math.round((w.total / most) * 140) }}>
              {split ? places.map((p, i) => ((w.heads.get(p.id) ?? 0) === 0 ? null : <span key={p.id} style={{ flex: w.heads.get(p.id), background: SHADES[i] }} />)).reverse() : <span style={{ flex: 1, background: SHADES[0] }} />}
            </span>
            <span className="tiny m">{t("figures.w", { n: w.week })}</span>
          </div>
        ))}
      </div>
      {split ? <div className="row wrap tiny" style={{ gap: 14 }}>{places.map((p, i) => <span key={p.id} className="row" style={{ gap: 6 }}><span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: SHADES[i] }} />{p.name}</span>)}</div> : null}
      <details>
        <summary className="tiny" style={{ cursor: "pointer" }}>{t("figures.numbers")}</summary>
        <Table label={t("figures.weeks")} rows={d.weeks} rowKey={(w) => w.monday} columns={[{ head: t("figures.week"), main: true, figure: true, cell: (w) => w.week }, ...places.map((p) => ({ head: p.name, cell: (w: Figures["weeks"][number]) => few(w.heads.get(p.id) ?? 0) })), { head: t("figures.all"), cell: (w) => few(w.total) }]} />
      </details>
      <p className="tiny">{rich("figures.weeksSub", { n: d.weeks.at(-1)?.week ?? 0, when: until })}</p>
    </Panel>
  );
}

function Heat({ grid: g, percent }: { grid: Grid; percent: (n: number) => string }) {
  const { t, locale } = useI18n();
  return (
    <div className="col" style={{ gap: 6, minWidth: 0 }}>
      <h3 className="h3"><bdi>{g.name}</bdi></h3>
      <div style={{ overflowX: "auto" }} tabIndex={0} role="group" aria-label={g.name}>
        <table className="s-heat" aria-label={`${t("figures.slots")}: ${g.name}`}>
          <thead><tr><td />{DAYS.map((day) => <th key={day} scope="col">{dayName(locale, day, "short")}</th>)}</tr></thead>
          <tbody>
            {g.starts.map((s) => (
              <tr key={s}>
                <th scope="row" className="m">{s}</th>
                {DAYS.map((day) => {
                  const c = g.cells.get(`${day} ${s}`);
                  return <td key={day}>{c === undefined ? <span /> : <span data-new={c.share === null ? "" : undefined} title={c.title} style={c.share === null ? undefined : { background: `color-mix(in srgb, var(--accent) ${String(Math.round(Math.min(100, c.share) * 0.4))}%, var(--surface))` }}><b className="m">{c.share === null ? t("figures.new") : percent(c.share)}</b><small dir="auto">{c.title}</small></span>}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
