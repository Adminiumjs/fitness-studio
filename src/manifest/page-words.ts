/** The studio's own pages' words, for the few sentences an e-mail or a log has to repeat exactly as they were shown. */
import ar from "../../translations/customer/ar-EG.json" with { type: "json" };
import cs from "../../translations/customer/cs-CZ.json" with { type: "json" };
import da from "../../translations/customer/da-DK.json" with { type: "json" };
import de from "../../translations/customer/de-DE.json" with { type: "json" };
import en from "../../translations/customer/en-US.json" with { type: "json" };
import fr from "../../translations/customer/fr-FR.json" with { type: "json" };
import zhCn from "../../translations/customer/zh-CN.json" with { type: "json" };
import zhTw from "../../translations/customer/zh-TW.json" with { type: "json" };
import type { Tag } from "./labels.ts";

export const PAGE_WORDS: Record<Tag, Readonly<Record<string, string>>> = { "en-US": en, "de-DE": de, "fr-FR": fr, "da-DK": da, "cs-CZ": cs, "ar-EG": ar, "zh-CN": zhCn, "zh-TW": zhTw };
