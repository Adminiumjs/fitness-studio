/** What a contract comes to, set apart right above the button that makes it. */
import { useId, type ReactNode } from "react";

export type Fact = [string, ReactNode];
export function KeyFacts({ title, facts }: { title: string; facts: readonly Fact[] }) {
  const id = useId();
  return (
    <section className="facts" aria-labelledby={id} data-facts="">
      <h2 className="h3" id={id}>
        {title}
      </h2>
      <dl>
        {facts.map(([k, v]) => (
          <div key={k} style={{ display: "contents" }}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
