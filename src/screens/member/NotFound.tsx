/** An address with nothing behind it. */
import { Btn, Icon } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { go } from "../../state/app.ts";

export function NotFound() {
  const { t } = useI18n();
  return (
    <div className="col" style={{ gap: 10, padding: "24px 0", alignItems: "flex-start" }}>
      <Icon name="compass" size={34} style={{ color: "var(--accent)" }} />
      <h1 className="h1">{t("state.notFound")}</h1>
      <p className="sub">{t("state.notFoundSub")}</p>
      <Btn kind="primary" onClick={() => go("timetable")}>
        {t("state.toTimetable")}
      </Btn>
    </div>
  );
}
