/** The staff side's first screen: the day's classes at the location on show. */
import type { ScreenProps } from "../../app/staffScreens.ts";
import { Loading, Nothing } from "../../components/States.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { addDays, dayIn, instantIn } from "../../i18n/format.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { str } from "../../data/rows.ts";
import { Page } from "../../staff/Frame.tsx";
import { useStaff } from "../../staff/state.ts";
import { useAsync } from "../../state/useAsync.ts";

export default function Today({ port }: ScreenProps) {
  const { t } = useI18n();
  const f = useFormat();
  const place = useStaff((s) => s.place);
  const day = dayIn(new Date(port.now()).toISOString(), port.zone());
  const rows = useAsync(
    async () => (await port.rows("sessions", { where: [{ column: "starts_at", op: "gte", value: instantIn(day, "00:00", port.zone()) }, { column: "starts_at", op: "lt", value: instantIn(addDays(day, 1), "00:00", port.zone()) }] })).sort((a, b) => String(a["starts_at"]).localeCompare(String(b["starts_at"]))),
    [port, day],
  );
  const list = rows.status === "ready" ? rows.value.filter((r) => place === null || r["location_id"] === place) : [];
  return (
    <Page title={t("staffnav.today")} sub={f.day(day)}>
      {rows.status === "loading" ? <Loading /> : null}
      {rows.status === "ready" && list.length === 0 ? <Nothing title={t("staff.noClasses")} /> : null}
      {list.length > 0 ? (
        <div className="card" style={{ overflowX: "auto" }}>
          <table className="tbl" aria-label={t("staffnav.today")}>
            <tbody>
              {list.map((r) => (
                <tr key={String(r["id"])}>
                  <td className="m">{f.span(String(r["starts_at"]), String(r["ends_at"]))}</td>
                  <td>
                    <b>{str(r["title"])}</b>
                  </td>
                  <td className="m">{`${String(r["booked"] ?? 0)} / ${String(r["places"] ?? 0)}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Page>
  );
}
