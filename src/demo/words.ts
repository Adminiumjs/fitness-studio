/**
 * The demo's own words, from `translations/demo/<language>.json`: the card's labels and the two lines that tell what the
 * waiting list did. No other build carries them.
 */
import ar from "../../translations/demo/ar-EG.json" with { type: "json" };
import cs from "../../translations/demo/cs-CZ.json" with { type: "json" };
import da from "../../translations/demo/da-DK.json" with { type: "json" };
import de from "../../translations/demo/de-DE.json" with { type: "json" };
import en from "../../translations/demo/en-US.json" with { type: "json" };
import fr from "../../translations/demo/fr-FR.json" with { type: "json" };
import zhCn from "../../translations/demo/zh-CN.json" with { type: "json" };
import zhTw from "../../translations/demo/zh-TW.json" with { type: "json" };

export type DemoWord = keyof typeof en;
export const DEMO_WORDS: Record<string, Record<DemoWord, string>> = { "en-US": en, "de-DE": de, "fr-FR": fr, "da-DK": da, "cs-CZ": cs, "ar-EG": ar, "zh-CN": zhCn, "zh-TW": zhTw };
export const demoWord = (locale: string, key: DemoWord): string => (DEMO_WORDS[locale] ?? en)[key];
