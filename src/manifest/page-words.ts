/** The studio's own pages' words, for the few sentences an e-mail or a log has to repeat exactly as they were shown. */
import ar from "../../translations/member/ar-EG.json" with { type: "json" };
import cs from "../../translations/member/cs-CZ.json" with { type: "json" };
import da from "../../translations/member/da-DK.json" with { type: "json" };
import de from "../../translations/member/de-DE.json" with { type: "json" };
import en from "../../translations/member/en-US.json" with { type: "json" };
import fr from "../../translations/member/fr-FR.json" with { type: "json" };
import zhCn from "../../translations/member/zh-CN.json" with { type: "json" };
import zhTw from "../../translations/member/zh-TW.json" with { type: "json" };
import type { Tag } from "./labels.ts";

export const PAGE_WORDS: Record<Tag, Readonly<Record<string, string>>> = { "en-US": en, "de-DE": de, "fr-FR": fr, "da-DK": da, "cs-CZ": cs, "ar-EG": ar, "zh-CN": zhCn, "zh-TW": zhTw };
