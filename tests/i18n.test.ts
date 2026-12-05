import type { Context, PublicAPI } from "@wox-launcher/wox-plugin"
import { describe, expect, it } from "vitest"
import {
  getActiveLanguage,
  i18nKey,
  setActiveLanguage,
  SUPPORTED_LANG_CODES,
  syncActiveLanguage,
  t,
  TRANSLATIONS,
  type TranslationKey
} from "../src/i18n"

const mockCtx: Context = {
  Values: {},
  Get: () => undefined,
  Set: () => {},
  Exists: () => false
}

function extractPlaceholders(value: string): string[] {
  return Array.from(value.matchAll(/\{([a-zA-Z0-9_]+)\}/g), (m) => m[1]).sort()
}

describe("1Password native Wox i18n", () => {
  it("keeps 100% key and placeholder parity across all 7 Wox languages", () => {
    const baseKeys = Object.keys(TRANSLATIONS.en_US).sort() as TranslationKey[]
    expect(SUPPORTED_LANG_CODES).toEqual(["en_US", "zh_CN", "ja_JP", "ko_KR", "ru_RU", "pt_BR", "es_ES"])

    for (const lang of SUPPORTED_LANG_CODES) {
      const catalog = TRANSLATIONS[lang]
      expect(catalog._lang_code).toBe(lang)
      expect(Object.keys(catalog).sort()).toEqual(baseKeys)

      for (const key of baseKeys) {
        expect(catalog[key].trim().length, `${lang}.${key} should not be empty`).toBeGreaterThan(0)
        expect(extractPlaceholders(catalog[key]), `placeholder mismatch in ${lang}.${key}`).toEqual(
          extractPlaceholders(TRANSLATIONS.en_US[key])
        )
      }
    }
  })

  it("syncs active language dynamically from Wox GetTranslation", async () => {
    let lang = "zh_CN"
    const api = {
      GetTranslation: async (_ctx: Context, key: string) => (key === "i18n:_lang_code" ? lang : key)
    } as unknown as PublicAPI

    await syncActiveLanguage(mockCtx, api)
    expect(getActiveLanguage()).toBe("zh_CN")
    expect(t("toast_synced", { count: 42 })).toContain("42")

    lang = "ja_JP"
    await syncActiveLanguage(mockCtx, api)
    expect(getActiveLanguage()).toBe("ja_JP")
    expect(t("gen_strong_title", { length: 20 })).toContain("20")

    expect(i18nKey("unlock_title")).toBe("i18n:unlock_title")
    setActiveLanguage("en_US")
  })
})
