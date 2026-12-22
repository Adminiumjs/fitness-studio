/**
 * The studio's own legal pages, drawn from Adminium's small Markdown as text and never as HTML. A text is shown in the
 * language it was written in, and the page says so when that is not the reader's: a legal text is not translated for them.
 */
import { modelFormFor, parse, type Block, type Inline } from "@adminiumjs/legal-kit";

import type { MemberScreenProps } from "../../app/MemberApp.tsx";
import { hrefOf } from "../../app/address.ts";
import { LEGAL_LABEL } from "../../components/Shell.tsx";
import { Btn, Go, Icon, Mono, Note } from "../../components/ui.tsx";
import type { LegalKind, Studio } from "../../data/port.ts";
import { useI18n } from "../../i18n/index.tsx";
import { matchLanguage, type Language } from "../../i18n/locale.ts";
import { useFormat } from "../../i18n/useFormat.tsx";
import { go, useApp } from "../../state/app.ts";
import { NotFound } from "./NotFound.tsx";

const base = (tag: string) => tag.toLowerCase().split("-")[0]!;
const Words = ({ line }: { line: Inline[] }) => (
  <>
    {line.map((x, i) =>
      x.kind === "link" ? (
        <a key={i} href={x.href} rel="noopener noreferrer">
          {x.text}
        </a>
      ) : (
        <span key={i}>{x.text}</span>
      ),
    )}
  </>
);
function BlockOf({ b }: { b: Block }) {
  if (b.kind === "heading") return <h2 className="h3" style={{ marginTop: 6 }}>{b.text}</h2>;
  if (b.kind === "para") return <p><Words line={b.text} /></p>;
  const items = b.items.map((it, i) => <li key={i}><Words line={it} /></li>);
  const style = { paddingInlineStart: 18, display: "flex", flexDirection: "column", gap: 4 } as const;
  return b.ordered ? <ol style={{ ...style, listStyle: "decimal" }}>{items}</ol> : <ul style={{ ...style, listStyle: "disc" }}>{items}</ul>;
}

const KINDS = Object.keys(LEGAL_LABEL) as LegalKind[];

export default function Legal({ rest }: MemberScreenProps) {
  const { t, locale } = useI18n();
  const f = useFormat();
  const { legal, studio } = useApp((s) => s);
  const kind = KINDS.find((k) => k === rest);
  const text = kind === undefined ? undefined : legal[kind];
  if (kind === undefined || text === undefined) return <NotFound />;
  const foreign = text.language !== null && base(text.language) !== base(locale);
  return (
    <article className="narrow col" style={{ gap: 16 }}>
      <h1 className="h1">{t(LEGAL_LABEL[kind])}</h1>
      {text.version !== null && text.publishedAt !== null ? (
        <p className="tiny">
          <Mono>{t("legal.version", { n: text.version, on: f.date(text.publishedAt) })}</Mono>
        </p>
      ) : null}
      {foreign ? <Note tone="t-info" icon="languages">{t("legal.notTranslated", { language: new Intl.DisplayNames([locale], { type: "language" }).of(base(text.language!)) ?? text.language! })}</Note> : null}
      <div className="col" lang={text.language ?? undefined} dir="auto">
        {parse(text.body).map((b, i) => (
          <BlockOf key={i} b={b} />
        ))}
      </div>
      {kind === "withdrawal" && studio !== null && studio.profile !== "us" ? <ModelForm language={matchLanguage(text.language) ?? matchLanguage(locale) ?? "en-US"} studio={studio} /> : null}
      {kind === "withdrawal" ? (
        // Whoever bought may withdraw without a sign-in: the page asks for what it needs.
        <Btn kind="primary" style={{ alignSelf: "flex-start" }} onClick={() => go("withdraw")}>
          {t("withdraw.title")}
        </Btn>
      ) : null}
    </article>
  );
}

/** The law's own model form, which the information above it speaks of: in that text's language, with the studio's name and address in it. */
function ModelForm({ language, studio }: { language: Language; studio: Studio }) {
  const form = modelFormFor(language, { name: studio.name, address: studio.address ?? "", email: studio.email ?? "" });
  return (
    <section className="card pad col" style={{ gap: 8 }} lang={language} dir="auto">
      <h2 className="h3">{form.title}</h2>
      <p className="tiny">{form.intro}</p>
      <p>{form.to}</p>
      <ul className="col" style={{ gap: 4 }}>{form.lines.map((line) => <li key={line}>{line}</li>)}</ul>
      <p className="tiny">{form.note}</p>
      {form.translation === null ? null : <p className="tiny">{form.translation}</p>}
    </section>
  );
}

/** What is kept and why, under a form that takes personal data, with the studio's privacy page where it is written. */
export function PrivacyLine({ children }: { children: string }) {
  const { t } = useI18n();
  const legal = useApp((s) => s.legal);
  return (
    <p className="tiny row" style={{ gap: 6, alignItems: "flex-start" }}>
      <Icon name="shield" size={14} style={{ marginTop: 2 }} />
      <span>
        {children}{" "}
        {legal.privacy !== undefined ? <Go href={hrefOf("legal", "privacy")} onGo={() => go("legal", "privacy")}>{t("legal.privacy")}</Go> : null}
      </span>
    </p>
  );
}
