/** An instructor's own pay: what each settled class paid this month, the rule it is worked out by, their statements. Nobody else's. */
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Chip, Mono, Note } from "../../components/ui.tsx";
import { addDays } from "../../i18n/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { useFormat } from "../../i18n/useFormat.tsx";
import { classesFrom, houseOf, klassOf, nameIn, setting, todayOf } from "../../staff/facts.ts";
import { Page } from "../../staff/Frame.tsx";
import { Cols, Link, None, Panel, Pending, Stack, Table } from "../../staff/parts.tsx";
import { classesOf, hasEarnings, linesSince, payoutsOf, statementsOf, type PayLine } from "../../staff/pay.ts";
import { useRead } from "../../staff/read.ts";
import { PaidOn } from "./Instructors.tsx";
import { RuleWords } from "./pay/RuleWords.tsx";

export default function MyPay({ port }: ScreenProps) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const today = todayOf(port);
  const month = `${today.slice(0, 7)}-01`;
  const read = useRead(async () => {
    const earns = hasEarnings(port);
    const [house, rules, steps, lines, statements, payouts, recent] = await Promise.all([houseOf(port), port.rows("pay_rules"), port.rows("pay_steps"), earns ? linesSince(port, month) : [], earns ? statementsOf(port) : [], earns ? payoutsOf(port) : [], classesFrom(port, addDays(today, -7), addDays(today, 1))]);
    return { house, rule: rules[0] ?? null, steps, lines, statements, payouts, classes: await classesOf(port, lines), open: recent.filter((c) => c.state === "taught" && c.pay !== null) };
  }, [port, month, today]);
  const d = read.status === "ready" ? read.value : null;
  if (d === null) return <Page title={t("staffnav.mypay")}><Pending read={read} /></Page>;
  const whenOf = (l: PayLine) => { const row = l.session === null ? undefined : d.classes.get(l.session); return row === undefined ? f.day(l.on) : f.when(klassOf(row).startsAt); };
  if (!hasEarnings(port)) return <Page title={t("staffnav.mypay")}><Note tone="t-n">{t("mypay.off")}</Note></Page>;
  return (
    <Page title={t("staffnav.mypay")}>
      <Cols wide="1.6fr 1fr">
        <Panel title={t("lines.month")} right={<Chip tone="t-acc"><Mono>{f.money(d.lines.reduce((n, l) => n + l.amount, 0))}</Mono></Chip>}>
          {d.lines.length === 0 ? <p className="sub">{t("lines.none")}</p> : (
            <Table label={t("lines.month")} rows={d.lines} rowKey={(l) => l.id} columns={[
              { head: t("s.class"), main: true, cell: (l) => <>{l.title === "" ? null : <><bdi>{l.title}</bdi> </>}<Mono>{whenOf(l)}</Mono>{l.kind === "correction" ? <span className="tiny" style={{ display: "block" }}>{t("lines.fix")}{l.why === null ? null : <>: <bdi>{l.why}</bdi></>}</span> : null}</> },
              { head: t("s.location"), cell: (l) => { const row = l.session === null ? undefined : d.classes.get(l.session); return row === undefined ? <None /> : nameIn(d.house.places, klassOf(row).placeId); } },
              { head: t("lines.people"), figure: true, cell: (l) => { const row = l.session === null ? undefined : d.classes.get(l.session); return row === undefined ? <None /> : klassOf(row).heads; } },
              { head: t("lines.pay"), figure: true, cell: (l) => f.money(l.amount) },
              { head: t("lines.settled"), cell: (l) => (l.at === null ? <None /> : <Mono>{f.when(l.at)}</Mono>) },
            ]} />
          )}
          <p className="tiny">{t("mypay.own")}</p>
        </Panel>
        <Stack>
          <Panel title={t("mypay.rule")}>
            {d.rule === null ? <p className="sub">{t("mypay.noRule")}</p> : <p><RuleWords rule={d.rule} steps={d.steps} /></p>}
            <p className="tiny">{t("payrule.when", { hours: setting(d.house, "settle_hours") })}</p>
          </Panel>
          {d.open.length > 0 ? (
            <Panel title={t("mypay.open")}>
              <ul className="col" style={{ gap: 10 }}>{d.open.map((c) => <li key={c.id}><Link view="session" rest={c.id} className="s-plain"><bdi>{c.title}</bdi></Link> <Mono>{f.when(c.startsAt)}</Mono><span className="tiny" style={{ display: "block" }}>{rich("pay.peopleTo", { n: c.heads, amount: f.money(c.pay ?? 0) })}{c.settlesAt === null ? null : <> · {rich("pay.settles", { when: f.when(c.settlesAt) })}</>}</span></li>)}</ul>
            </Panel>
          ) : null}
          <Panel title={t("mypay.statements")}>
            {d.statements.length === 0 ? <p className="sub">{t("lines.noStatements")}</p> : (
              <ul>{d.statements.map((s) => <li key={s.id} className="s-line"><span className="grow"><Mono>{s.no}</Mono><span className="tiny" style={{ display: "block" }}>{t("lines.until")} <Mono>{f.date(s.until)}</Mono> · {t("lines.n", { n: s.lines })}</span><PaidOn statement={s} payouts={d.payouts} /></span><Mono>{f.money(s.total)}</Mono></li>)}</ul>
            )}
          </Panel>
        </Stack>
      </Cols>
    </Page>
  );
}
