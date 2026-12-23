/** The classes a studio teaches, one card each. */
import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { hrefOf } from "../../app/address.ts";
import { Cover } from "../../components/parts.tsx";
import { Chip, Go } from "../../components/ui.tsx";
import { useI18n } from "../../i18n/index.tsx";
import { go, useApp } from "../../state/app.ts";

export default function ClassTypes({ house }: MemberScreenProps) {
  const { t } = useI18n();
  const guardian = useApp((s) => (s.me?.children.length ?? 0) > 0);
  return (
    <>
      <h1 className="h1">{t("nav.types")}</h1>
      <div className="cards">
        {house.types.filter((x) => x.kind === "class" || guardian).map((x) => (
          <article key={x.id} className="card" style={{ overflow: "hidden" }}>
            <Cover icon={x.icon} picture={x.picture} level={x.level} />
            <div className="pad col" style={{ gap: 8 }}>
              <h2 className="h3">
                <Go className="link" href={hrefOf("type", x.id)} onGo={() => go("type", x.id)}>
                  {x.name}
                </Go>
              </h2>
              {x.about !== null ? <p className="sub" dir="auto">{x.about}</p> : null}
              <div className="row wrap" style={{ gap: 6 }}>
                <Chip icon="clock">{t("type.minutes", { n: x.minutes })}</Chip>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
