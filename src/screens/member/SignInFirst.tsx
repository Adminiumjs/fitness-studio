/** A screen that is about one person, asked for by nobody in particular. */
import { Btn } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { signInThen } from "../../state/app.ts";
import type { MemberView } from "../../surface-nav.ts";

export function SignInFirst({ title, view, rest = null }: { title: string; view: MemberView; rest?: string | null }) {
  const { t } = useI18n();
  return (
    <div className="col" style={{ alignItems: "flex-start" }}>
      <h1 className="h1">{title}</h1>
      <p className="sub">{t("signin.first")}</p>
      <Btn kind="primary" onClick={() => signInThen(view, rest)}>
        {t("nav.signIn")}
      </Btn>
    </div>
  );
}
