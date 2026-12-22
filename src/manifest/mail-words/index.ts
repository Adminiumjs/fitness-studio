import type { Tag } from "../labels.ts";
import { AR_EG } from "./ar-EG.ts";
import { CS_CZ } from "./cs-CZ.ts";
import { DA_DK } from "./da-DK.ts";
import { DE_DE } from "./de-DE.ts";
import { EN_US, type MailWords } from "./en-US.ts";
import { FR_FR } from "./fr-FR.ts";
import { ZH_CN } from "./zh-CN.ts";
import { ZH_TW } from "./zh-TW.ts";

export type { MailWords };
export const MAIL_WORDS: Record<Tag, MailWords> = { "en-US": EN_US, "de-DE": DE_DE, "fr-FR": FR_FR, "da-DK": DA_DK, "cs-CZ": CS_CZ, "ar-EG": AR_EG, "zh-CN": ZH_CN, "zh-TW": ZH_TW };
