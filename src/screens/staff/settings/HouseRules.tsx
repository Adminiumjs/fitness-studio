/** The house rules, a version at a time. A published one is never changed: the next replaces it, and everybody signs again. */
import { useState } from "react";

import { Sheet } from "../../../components/Sheet.tsx";
import { Btn, Chip, Note } from "../../../components/ui.tsx";
import { num, str, type Row } from "../../../data/rows.ts";
import { useI18n } from "../../../i18n/index.tsx";
import { useFormat } from "../../../i18n/useFormat.tsx";
import { Panel, Problem, TextArea } from "../../../staff/parts.tsx";
import { draftsFor, filled } from "../../../legal/drafts.ts";
import type { StaffPort } from "../../../staff/port.ts";
import { usePress } from "../../../staff/read.ts";
import { tell } from "../../../staff/state.ts";

const linesOf = (body: string) => body.split("\n").map((l) => l.trim()).filter((l) => l !== "");

export function HouseRules({ port, rules, settings }: { port: StaffPort; rules: Row[]; settings: Row }) {
  const { t, rich } = useI18n();
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const current = rules.find((r) => r["state"] === "current");
  return (
    <Panel title={t("signed.title")} id="set-rules" right={<>{current === undefined ? null : <Chip>{`v${String(num(current["version"]))}`}</Chip>}<Btn small icon="pencil" onClick={() => setOpen(true)}>{t(current === undefined ? "houserules.first" : "houserules.next")}</Btn></>}>
      {current === undefined ? <p className="sub">{t("houserules.none")}</p> : (
        <>
          <ol className="col" style={{ gap: 6, paddingInlineStart: 20, listStyle: "decimal" }}>{linesOf(str(current["body"]) ?? "").map((l, i) => <li key={i} dir="auto">{l}</li>)}</ol>
          {str(current["published_at"]) === null ? null : <p className="tiny">{rich("houserules.since", { when: f.when(String(current["published_at"])) })}</p>}
        </>
      )}
      {open ? <NextVersion port={port} rules={rules} settings={settings} onClose={() => setOpen(false)} /> : null}
    </Panel>
  );
}

function NextVersion({ port, rules, settings, onClose }: { port: StaffPort; rules: Row[]; settings: Row; onClose: () => void }) {
  const { t } = useI18n();
  const f = useFormat();
  const p = usePress();
  const current = rules.find((r) => r["state"] === "current");
  const draft = rules.find((r) => r["state"] === "draft");
  const [body, setBody] = useState(str(draft?.["body"]) ?? str(current?.["body"]) ?? "");
  const version = draft === undefined ? Math.max(0, ...rules.map((r) => num(r["version"]) ?? 0)) + 1 : (num(draft["version"]) ?? 1);
  const ours = draftsFor(str(settings["legal_profile"]) ?? "").find((d) => d.kind === "house_rules");
  const text = linesOf(body).join("\n");
  const same = text === linesOf(str(current?.["body"]) ?? "").join("\n");
  // The draft is kept first: stopped halfway, it is there to publish on the next press.
  const publish = () => p.press(async () => {
    const row = draft === undefined ? await port.create("house_rules", { version, body: text }) : await port.update("house_rules", String(draft["id"]), { body: text });
    if (current !== undefined) await port.update("house_rules", String(current["id"]), { state: "replaced" });
    await port.update("house_rules", String(row["id"]), { state: "current" });
  }).then((ok) => { if (ok) { tell(t("houserules.done")); onClose(); } });
  return (
    <Sheet title={t("houserules.version", { n: version })} onClose={onClose} foot={<><Btn kind="quiet" onClick={onClose}>{t("s.cancel")}</Btn><Btn kind="primary" busy={p.busy} disabled={text === "" || same} onClick={() => void publish()}>{t("houserules.publish")}</Btn></>}>
      <TextArea label={t("houserules.text")} hint={t("houserules.textHint")} value={body} rows={12} maxLength={4000} onChange={(e) => setBody(e.target.value)} />
      {body.trim() === "" && ours !== undefined ? <Btn small icon="file-text" onClick={() => setBody(filled(ours, settings, (n) => f.money(n)))}>{t("houserules.fromDraft")}</Btn> : null}
      {current === undefined ? null : <Note tone="t-warn" icon="file-check">{t("houserules.again")}</Note>}
      <Problem error={p.error} />
    </Sheet>
  );
}
