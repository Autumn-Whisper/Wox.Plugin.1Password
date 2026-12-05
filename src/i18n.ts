import type { Context, PublicAPI } from "@wox-launcher/wox-plugin"
import enUS from "../lang/en_US.json"
import esES from "../lang/es_ES.json"
import jaJP from "../lang/ja_JP.json"
import koKR from "../lang/ko_KR.json"
import ptBR from "../lang/pt_BR.json"
import ruRU from "../lang/ru_RU.json"
import zhCN from "../lang/zh_CN.json"

export type SupportedLangCode = "en_US" | "zh_CN" | "ja_JP" | "ko_KR" | "ru_RU" | "pt_BR" | "es_ES"
export type TranslationKey = keyof typeof enUS

export const TRANSLATIONS: Record<SupportedLangCode, Record<TranslationKey, string>> = {
  en_US: enUS,
  zh_CN: zhCN,
  ja_JP: jaJP,
  ko_KR: koKR,
  ru_RU: ruRU,
  pt_BR: ptBR,
  es_ES: esES
}

export const SUPPORTED_LANG_CODES = Object.keys(TRANSLATIONS) as SupportedLangCode[]

let activeLang: SupportedLangCode = "en_US"

export function isSupportedLangCode(code: string): code is SupportedLangCode {
  return Object.prototype.hasOwnProperty.call(TRANSLATIONS, code)
}

export function getActiveLanguage(): SupportedLangCode {
  return activeLang
}

export function setActiveLanguage(code: string): SupportedLangCode {
  const trimmed = code.trim()
  if (isSupportedLangCode(trimmed)) {
    activeLang = trimmed
    return activeLang
  }
  activeLang = "en_US"
  return activeLang
}

export async function syncActiveLanguage(ctx: Context, api?: PublicAPI): Promise<SupportedLangCode> {
  if (!api) {
    return activeLang
  }
  try {
    const resolved = await api.GetTranslation(ctx, "i18n:_lang_code")
    if (isSupportedLangCode(resolved.trim())) {
      activeLang = resolved.trim() as SupportedLangCode
      return activeLang
    }
  } catch {
    // Keep last known language on transient IPC errors
  }
  return activeLang
}

export function i18nKey(key: TranslationKey): string {
  return `i18n:${key}`
}

export function t(
  key: TranslationKey,
  vars?: Record<string, string | number>,
  lang: SupportedLangCode = activeLang
): string {
  const catalog = TRANSLATIONS[lang] ?? TRANSLATIONS.en_US
  let template = catalog[key] ?? TRANSLATIONS.en_US[key] ?? key
  if (vars) {
    for (const [varName, value] of Object.entries(vars)) {
      template = template.replaceAll(`{${varName}}`, String(value))
    }
  }
  return template
}

const CATEGORY_KEY_MAP: Record<string, TranslationKey> = {
  LOGIN: "cat_login",
  PASSWORD: "cat_password",
  API_CREDENTIAL: "cat_api_credential",
  SSH_KEY: "cat_ssh_key",
  SECURE_NOTE: "cat_secure_note",
  CREDIT_CARD: "cat_credit_card",
  BANK_ACCOUNT: "cat_bank_account",
  IDENTITY: "cat_identity",
  SERVER: "cat_server",
  DATABASE: "cat_database",
  DOCUMENT: "cat_document",
  SOFTWARE_LICENSE: "cat_software_license",
  EMAIL_ACCOUNT: "cat_email_account",
  WIRELESS_ROUTER: "cat_wireless_router"
}

export function getCategoryTranslationKey(category: string): TranslationKey {
  const normalized = category.trim().toUpperCase().replace(/\s+/g, "_")
  return CATEGORY_KEY_MAP[normalized] ?? "cat_other"
}
