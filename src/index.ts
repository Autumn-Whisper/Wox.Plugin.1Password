import type {
  Context,
  Plugin,
  PluginInitParams,
  PublicAPI,
  Query,
  QueryRefinement,
  QueryResponse,
  Result,
  ResultAction,
  ResultTail,
  WoxPreview
} from "@wox-launcher/wox-plugin"
import { cancelClipboardClearTimer, copyPlainValue, copySecretValue } from "./clipboard"
import {
  generateAlnumPassword,
  generatePassphrase,
  generatePin,
  generateStrongPassword,
  parseGeneratorRequest
} from "./generator"
import { getCategoryTranslationKey, i18nKey, syncActiveLanguage, t, type TranslationKey } from "./i18n"
import { APP_ICON, getCategoryIcon, UI_ICONS } from "./icons"
import {
  build1PasswordDeepLink,
  extractItemFieldValue,
  fetchOpItemDetail,
  fetchOpItemOtp,
  open1PasswordApp,
  openExternalUri,
  type FieldLookupKind
} from "./opClient"
import { resolveSubcommand, searchOpItems, type CategoryFilter } from "./search"
import { OnePasswordMemoryStore } from "./store"
import { DEFAULT_SETTINGS, type DefaultLoginAction, type OnePasswordSettings, type OpItemSummary } from "./types"

let api: PublicAPI | undefined
let settings: OnePasswordSettings = { ...DEFAULT_SETTINGS }
const store = new OnePasswordMemoryStore()

const isMac = process.platform === "darwin"
const MOD = isMac ? "Cmd" : "Ctrl"
const OP_CLI_DOCS_URL = "https://developer.1password.com/docs/cli/get-started/"

function shortenUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "")
}

async function showToast(ctx: Context, message: string): Promise<void> {
  if (!api) return
  try {
    await api.ShowToastMsg(ctx, { Message: message, Title: i18nKey("plugin_name") })
  } catch {
    await api.Notify(ctx, message)
  }
}

async function copySecretWithFeedback(
  ctx: Context,
  secret: string,
  labelKey: TranslationKey
): Promise<void> {
  const { autoClearSeconds } = await copySecretValue(ctx, secret, settings, api)
  const label = t(labelKey)
  const msg =
    autoClearSeconds > 0
      ? t("toast_copied_secret_clear", { label, seconds: autoClearSeconds })
      : t("toast_copied_secret", { label })
  await showToast(ctx, msg)
}

async function copyPlainWithFeedback(
  ctx: Context,
  value: string,
  labelKey: TranslationKey
): Promise<void> {
  await copyPlainValue(ctx, value, api)
  await showToast(ctx, t("toast_copied_plain", { label: t(labelKey) }))
}

async function fetchAndCopyField(
  ctx: Context,
  item: OpItemSummary,
  kind: FieldLookupKind,
  labelKey: TranslationKey,
  concealed: boolean
): Promise<boolean> {
  try {
    const detail = await fetchOpItemDetail(item.id, item.vault.id, settings)
    const value = extractItemFieldValue(detail, kind)
    if (!value) {
      await showToast(ctx, t("toast_no_field", { field: t(labelKey) }))
      return false
    }
    if (concealed) {
      await copySecretWithFeedback(ctx, value, labelKey)
    } else {
      await copyPlainWithFeedback(ctx, value, labelKey)
    }
    return true
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    await api?.Log(ctx, "Error", `Failed to retrieve field (${kind}) for item ${item.id}: ${msg}`)
    await showToast(ctx, `1Password: ${msg}`)
    return false
  }
}

async function fetchAndCopyOtp(ctx: Context, item: OpItemSummary): Promise<void> {
  try {
    const otp = await fetchOpItemOtp(item.id, item.vault.id, settings)
    if (!otp) {
      await showToast(ctx, t("toast_no_otp"))
      return
    }
    await copySecretWithFeedback(ctx, otp, "action_copy_otp")
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    await api?.Log(ctx, "Error", `Failed to retrieve OTP for item ${item.id}: ${msg}`)
    await showToast(ctx, `1Password: ${msg}`)
  }
}

async function triggerUnlockAndSync(ctx: Context): Promise<void> {
  const toolbarId = "1password-sync"
  try {
    await api?.ShowToolbarMsg(ctx, {
      Id: toolbarId,
      Title: t("syncing_title"),
      Icon: APP_ICON,
      Indeterminate: true,
      IsPersist: true
    })
  } catch {
    // Toolbar msg optional
  }

  try {
    const items = await store.sync(settings)
    await api?.ClearToolbarMsg(ctx, toolbarId)
    await showToast(ctx, t("toast_synced", { count: items.length }))
    await api?.RefreshQuery(ctx, { PreserveSelectedIndex: false })
  } catch (err) {
    await api?.ClearToolbarMsg(ctx, toolbarId)
    const msg = err instanceof Error ? err.message : String(err)
    await api?.Log(ctx, "Error", `1Password sync failed: ${msg}`)
    await api?.RefreshQuery(ctx, { PreserveSelectedIndex: false })
  }
}

function buildItemPreview(item: OpItemSummary): WoxPreview {
  const catLabel = t(getCategoryTranslationKey(item.category))
  const lines = [`### ${item.title}`, ""]
  const tags: Array<{ Label: string; Tooltip?: string }> = [
    { Label: catLabel, Tooltip: t("meta_category") },
    { Label: item.vault.name, Tooltip: t("meta_vault") }
  ]

  lines.push(`- **${t("meta_category")}**: ${catLabel}`)
  lines.push(`- **${t("meta_vault")}**: ${item.vault.name}`)
  if (item.additionalInformation) {
    lines.push(`- **${t("meta_username")}**: \`${item.additionalInformation}\``)
  }
  if (item.primaryUrl) {
    lines.push(`- **${t("meta_url")}**: \`${item.primaryUrl}\``)
  }
  if (item.tags.length > 0) {
    lines.push(`- **${t("meta_tags")}**: ${item.tags.join(", ")}`)
  }
  if (item.updatedAt) {
    const formatted = new Date(item.updatedAt).toLocaleDateString()
    lines.push(`- **${t("meta_updated")}**: ${formatted}`)
  }
  lines.push("", `> ${t("meta_security_note")}`)

  return {
    DefaultHidden: true,
    PreviewType: "markdown",
    PreviewData: lines.join("\n"),
    PreviewTags: tags
  }
}

function buildItemActions(item: OpItemSummary, otpMode: boolean): ResultAction[] {
  const account = store.getPrimaryAccount(settings)
  const deepLink = build1PasswordDeepLink(item, account)
  const cat = item.category.toUpperCase()

  const openInAppAction: ResultAction = {
    Name: i18nKey("action_open_in_app"),
    Hotkey: `${MOD}+Shift+O`,
    Icon: APP_ICON,
    Action: async () => {
      await openExternalUri(deepLink)
    }
  }

  const openUrlAction: ResultAction | null = item.primaryUrl
    ? {
        Name: i18nKey("action_open_url"),
        Hotkey: `${MOD}+O`,
        Icon: { ImageType: "emoji", ImageData: "🌐" },
        Action: async () => {
          await openExternalUri(item.primaryUrl!)
        }
      }
    : null

  const copyOtpAction: ResultAction = {
    Name: i18nKey("action_copy_otp"),
    Hotkey: `${MOD}+T`,
    Icon: UI_ICONS.otp,
    Action: async (ctx) => {
      await fetchAndCopyOtp(ctx, item)
    }
  }

  if (cat === "LOGIN") {
    const copyPassAction: ResultAction = {
      Name: i18nKey("action_copy_password"),
      Icon: getCategoryIcon("PASSWORD"),
      Action: async (ctx) => {
        await fetchAndCopyField(ctx, item, "password", "action_copy_password", true)
      }
    }

    const copyUserAction: ResultAction = {
      Name: i18nKey("action_copy_username"),
      Hotkey: `${MOD}+U`,
      Icon: getCategoryIcon("IDENTITY"),
      Action: async (ctx) => {
        if (item.additionalInformation && !item.additionalInformation.includes("•")) {
          await copyPlainWithFeedback(ctx, item.additionalInformation, "action_copy_username")
          return
        }
        await fetchAndCopyField(ctx, item, "username", "action_copy_username", false)
      }
    }

    const openAndCopyAction: ResultAction | null = item.primaryUrl
      ? {
          Name: i18nKey("action_open_and_copy"),
          Hotkey: `${MOD}+Shift+Enter`,
          Icon: getCategoryIcon("LOGIN"),
          Action: async (ctx) => {
            const ok = await fetchAndCopyField(ctx, item, "password", "action_copy_password", true)
            if (ok && item.primaryUrl) {
              await openExternalUri(item.primaryUrl)
            }
          }
        }
      : null

    if (otpMode) {
      return [
        { ...copyOtpAction, IsDefault: true, Hotkey: undefined },
        { ...copyPassAction, Hotkey: `${MOD}+C` },
        copyUserAction,
        ...(openUrlAction ? [openUrlAction] : []),
        openInAppAction
      ]
    }

    if (settings.defaultLoginAction === "open_in_app") {
      return [
        { ...openInAppAction, IsDefault: true, Hotkey: undefined },
        { ...copyPassAction, Hotkey: `${MOD}+C` },
        copyUserAction,
        copyOtpAction,
        ...(openUrlAction ? [openUrlAction] : [])
      ]
    }

    if (settings.defaultLoginAction === "open_and_copy" && openAndCopyAction) {
      return [
        { ...openAndCopyAction, IsDefault: true, Hotkey: undefined },
        { ...copyPassAction, Hotkey: `${MOD}+C` },
        copyUserAction,
        copyOtpAction,
        openInAppAction
      ]
    }

    return [
      { ...copyPassAction, IsDefault: true },
      copyUserAction,
      copyOtpAction,
      ...(openAndCopyAction ? [openAndCopyAction] : []),
      ...(openUrlAction ? [openUrlAction] : []),
      openInAppAction
    ]
  }

  if (cat === "CREDIT_CARD") {
    return [
      {
        Name: i18nKey("action_copy_card_number"),
        IsDefault: true,
        Icon: getCategoryIcon("CREDIT_CARD"),
        Action: async (ctx) => {
          await fetchAndCopyField(ctx, item, "card_number", "action_copy_card_number", true)
        }
      },
      {
        Name: i18nKey("action_copy_cvv"),
        Hotkey: `${MOD}+Shift+C`,
        Icon: getCategoryIcon("PASSWORD"),
        Action: async (ctx) => {
          await fetchAndCopyField(ctx, item, "cvv", "action_copy_cvv", true)
        }
      },
      openInAppAction
    ]
  }

  if (cat === "SSH_KEY") {
    return [
      {
        Name: i18nKey("action_copy_public_key"),
        IsDefault: true,
        Icon: getCategoryIcon("SSH_KEY"),
        Action: async (ctx) => {
          await fetchAndCopyField(ctx, item, "public_key", "action_copy_public_key", false)
        }
      },
      {
        Name: i18nKey("action_copy_private_key"),
        Hotkey: `${MOD}+Shift+K`,
        Icon: getCategoryIcon("PASSWORD"),
        Action: async (ctx) => {
          await fetchAndCopyField(ctx, item, "private_key", "action_copy_private_key", true)
        }
      },
      openInAppAction
    ]
  }

  if (cat === "API_CREDENTIAL") {
    return [
      {
        Name: i18nKey("action_copy_credential"),
        IsDefault: true,
        Icon: getCategoryIcon("API_CREDENTIAL"),
        Action: async (ctx) => {
          await fetchAndCopyField(ctx, item, "credential", "action_copy_credential", true)
        }
      },
      {
        Name: i18nKey("action_copy_username"),
        Hotkey: `${MOD}+U`,
        Icon: getCategoryIcon("IDENTITY"),
        Action: async (ctx) => {
          await fetchAndCopyField(ctx, item, "username", "action_copy_username", false)
        }
      },
      ...(openUrlAction ? [openUrlAction] : []),
      openInAppAction
    ]
  }

  if (cat === "SECURE_NOTE") {
    return [
      {
        Name: i18nKey("action_copy_note"),
        IsDefault: true,
        Icon: getCategoryIcon("SECURE_NOTE"),
        Action: async (ctx) => {
          await fetchAndCopyField(ctx, item, "note", "action_copy_note", true)
        }
      },
      openInAppAction
    ]
  }

  return [
    {
      Name: cat === "PASSWORD" ? i18nKey("action_copy_password") : i18nKey("action_copy_secret"),
      IsDefault: true,
      Icon: getCategoryIcon(cat),
      Action: async (ctx) => {
        await fetchAndCopyField(
          ctx,
          item,
          cat === "PASSWORD" ? "password" : "primary_secret",
          cat === "PASSWORD" ? "action_copy_password" : "action_copy_secret",
          true
        )
      }
    },
    ...(openUrlAction ? [openUrlAction] : []),
    openInAppAction
  ]
}

function buildItemResult(item: OpItemSummary, score: number, otpMode: boolean): Result {
  const catKey = getCategoryTranslationKey(item.category)
  const subParts: string[] = []
  if (item.additionalInformation) {
    subParts.push(item.additionalInformation)
  }
  if (item.primaryUrl) {
    subParts.push(shortenUrl(item.primaryUrl))
  }
  if (subParts.length === 0) {
    subParts.push(t(catKey))
  }

  const tails: ResultTail[] = []
  tails.push({ Type: "text", Text: i18nKey(catKey) })
  if (item.vault.name) {
    tails.push({ Type: "text", Text: item.vault.name })
  }

  return {
    Id: `1p-item-${item.id}`,
    IdentityKey: `1p-item-${item.id}`,
    Title: item.title,
    SubTitle: subParts.join(" · "),
    Icon: otpMode ? UI_ICONS.otp : getCategoryIcon(item.category),
    Score: score,
    Group: item.favorite ? i18nKey("group_favorites") : i18nKey("group_items"),
    GroupScore: item.favorite ? 500 : 300,
    Tails: tails,
    Preview: buildItemPreview(item),
    Actions: buildItemActions(item, otpMode)
  }
}

function buildGeneratorResults(searchText: string): Result[] {
  const { length, words, pinLength } = parseGeneratorRequest(searchText)
  const candidates = [
    generateStrongPassword(length),
    generateAlnumPassword(length),
    generatePassphrase(words),
    generatePin(pinLength)
  ]

  return candidates.map((cand, idx) => {
    let title = ""
    let sub = ""
    if (cand.kind === "strong") {
      title = t("gen_strong_title", { length: cand.length })
      sub = `${cand.value}  ·  ${t("gen_strong_sub", { bits: cand.entropyBits })}`
    } else if (cand.kind === "alnum") {
      title = t("gen_alnum_title", { length: cand.length })
      sub = `${cand.value}  ·  ${t("gen_alnum_sub", { bits: cand.entropyBits })}`
    } else if (cand.kind === "passphrase") {
      title = t("gen_passphrase_title", { words: cand.words ?? words })
      sub = `${cand.value}  ·  ${t("gen_passphrase_sub")}`
    } else {
      title = t("gen_pin_title", { length: cand.length })
      sub = `${cand.value}  ·  ${t("gen_pin_sub")}`
    }

    return {
      Id: `1p-gen-${cand.kind}-${idx}`,
      Title: title,
      SubTitle: sub,
      Icon: UI_ICONS.generator,
      Score: 200 - idx * 10,
      Group: i18nKey("group_generator"),
      GroupScore: 500,
      Tails: [{ Type: "text", Text: i18nKey("badge_concealed"), TextCategory: "success" }],
      Actions: [
        {
          Name: i18nKey("action_copy_generated"),
          IsDefault: true,
          Icon: UI_ICONS.generator,
          Action: async (ctx) => {
            await copySecretWithFeedback(ctx, cand.value, "cat_password")
          }
        },
        {
          Name: i18nKey("action_regenerate"),
          Hotkey: `${MOD}+R`,
          PreventHideAfterAction: true,
          Icon: UI_ICONS.sync,
          Action: async (ctx) => {
            await api?.RefreshQuery(ctx, { PreserveSelectedIndex: true })
          }
        }
      ]
    }
  })
}

function buildLockedResults(trigger: string): Result[] {
  return [
    {
      Id: "1p-unlock-sync",
      Title: i18nKey("unlock_title"),
      SubTitle: i18nKey("unlock_sub"),
      Icon: UI_ICONS.unlock,
      Score: 300,
      Group: i18nKey("group_actions"),
      GroupScore: 600,
      Actions: [
        {
          Name: i18nKey("unlock_action"),
          IsDefault: true,
          PreventHideAfterAction: true,
          Icon: UI_ICONS.unlock,
          Action: async (ctx) => {
            await triggerUnlockAndSync(ctx)
          }
        }
      ]
    },
    {
      Id: "1p-open-app",
      Title: i18nKey("op_open_app"),
      SubTitle: "1Password 8",
      Icon: APP_ICON,
      Score: 200,
      Group: i18nKey("group_actions"),
      GroupScore: 600,
      Actions: [
        {
          Name: i18nKey("op_open_app"),
          IsDefault: true,
          Icon: APP_ICON,
          Action: async () => {
            await open1PasswordApp()
          }
        }
      ]
    },
    {
      Id: "1p-jump-generator",
      Title: i18nKey("group_generator"),
      SubTitle: i18nKey("gen_hint_sub"),
      Icon: UI_ICONS.generator,
      Score: 150,
      Group: i18nKey("group_actions"),
      GroupScore: 600,
      Actions: [
        {
          Name: i18nKey("group_generator"),
          IsDefault: true,
          PreventHideAfterAction: true,
          Icon: UI_ICONS.generator,
          Action: async (ctx) => {
            await api?.ChangeQuery(ctx, {
              QueryType: "input",
              QueryText: `${trigger} gen `
            })
          }
        }
      ]
    }
  ]
}

function buildRefinements(): QueryRefinement[] {
  const items = store.getItems()
  const vaults = store.getVaults()

  const refinements: QueryRefinement[] = [
    {
      Id: "category",
      Title: t("filter_category"),
      Type: "singleSelect",
      DefaultValue: ["all"],
      Hotkey: isMac ? "cmd+shift+t" : "ctrl+shift+t",
      Options: [
        { Value: "all", Title: t("filter_all"), Count: items.length },
        { Value: "favorite", Title: t("badge_favorite"), Count: items.filter((i) => i.favorite).length },
        { Value: "login", Title: t("cat_login"), Count: items.filter((i) => i.category === "LOGIN").length },
        { Value: "password", Title: t("cat_password"), Count: items.filter((i) => i.category === "PASSWORD" || i.category === "LOGIN").length },
        {
          Value: "ssh",
          Title: t("cat_api_credential"),
          Count: items.filter((i) => ["SSH_KEY", "API_CREDENTIAL", "SERVER", "DATABASE"].includes(i.category)).length
        },
        {
          Value: "card",
          Title: t("cat_credit_card"),
          Count: items.filter((i) => ["CREDIT_CARD", "BANK_ACCOUNT"].includes(i.category)).length
        },
        {
          Value: "note",
          Title: t("cat_secure_note"),
          Count: items.filter((i) => ["SECURE_NOTE", "DOCUMENT", "IDENTITY", "SOFTWARE_LICENSE"].includes(i.category)).length
        }
      ]
    }
  ]

  if (vaults.length > 1) {
    refinements.push({
      Id: "vault",
      Title: t("filter_vault"),
      Type: "singleSelect",
      DefaultValue: ["all"],
      Hotkey: isMac ? "cmd+shift+b" : "ctrl+shift+b",
      Options: [
        { Value: "all", Title: t("filter_all_vaults") },
        ...vaults.map((v) => ({
          Value: v.id,
          Title: v.name,
          Count: items.filter((i) => i.vault.id === v.id).length
        }))
      ]
    })
  }

  return refinements
}

async function loadSettings(ctx: Context): Promise<void> {
  if (!api) return
  const [defaultActionRaw, autoUnlockRaw, concealRaw, clearSecsRaw, ttlRaw, account, opPath] =
    await Promise.all([
      api.GetSetting(ctx, "defaultLoginAction"),
      api.GetSetting(ctx, "autoUnlock"),
      api.GetSetting(ctx, "concealClipboard"),
      api.GetSetting(ctx, "clearClipboardSeconds"),
      api.GetSetting(ctx, "cacheTtlMinutes"),
      api.GetSetting(ctx, "account"),
      api.GetSetting(ctx, "opExecutablePath")
    ])

  const defaultLoginAction: DefaultLoginAction =
    defaultActionRaw === "open_in_app" || defaultActionRaw === "open_and_copy" || defaultActionRaw === "copy_password"
      ? defaultActionRaw
      : DEFAULT_SETTINGS.defaultLoginAction

  const clearSeconds = Number.parseInt(clearSecsRaw, 10)
  const ttlMinutes = Number.parseInt(ttlRaw, 10)

  settings = {
    defaultLoginAction,
    autoUnlock: autoUnlockRaw === "true",
    concealClipboard: concealRaw ? concealRaw !== "false" : DEFAULT_SETTINGS.concealClipboard,
    clearClipboardSeconds:
      Number.isFinite(clearSeconds) && clearSeconds >= 0 ? clearSeconds : DEFAULT_SETTINGS.clearClipboardSeconds,
    cacheTtlMinutes: Number.isFinite(ttlMinutes) && ttlMinutes >= 1 ? ttlMinutes : DEFAULT_SETTINGS.cacheTtlMinutes,
    account: account?.trim() || "",
    opExecutablePath: opPath?.trim() || ""
  }

  await syncActiveLanguage(ctx, api)
}

export const plugin: Plugin = {
  init: async (ctx: Context, initParams: PluginInitParams) => {
    api = initParams.API
    await loadSettings(ctx)

    await api.OnSettingChanged(ctx, (settingCtx, key, value) => {
      if (key === "defaultLoginAction") {
        if (value === "copy_password" || value === "open_in_app" || value === "open_and_copy") {
          settings.defaultLoginAction = value
        }
      } else if (key === "autoUnlock") {
        settings.autoUnlock = value === "true"
      } else if (key === "concealClipboard") {
        settings.concealClipboard = value !== "false"
      } else if (key === "clearClipboardSeconds") {
        const n = Number.parseInt(value, 10)
        if (Number.isFinite(n) && n >= 0) {
          settings.clearClipboardSeconds = n
        }
      } else if (key === "cacheTtlMinutes") {
        const n = Number.parseInt(value, 10)
        if (Number.isFinite(n) && n >= 1) {
          settings.cacheTtlMinutes = n
        }
      } else if (key === "account") {
        settings.account = value.trim()
        store.lock()
      } else if (key === "opExecutablePath") {
        settings.opExecutablePath = value.trim()
        store.lock()
      }
      void api?.Log(settingCtx, "Info", `Updated 1Password setting ${key}`)
    })

    await api.OnUnload(ctx, async () => {
      store.lock()
      cancelClipboardClearTimer()
    })

    await api.Log(ctx, "Info", "1Password plugin initialized (lazy unlock mode, zero disk cache)")
  },

  query: async (ctx: Context, query: Query): Promise<QueryResponse> => {
    if (query.Type !== "input") {
      return { Results: [] }
    }

    await syncActiveLanguage(ctx, api)

    const trigger = query.TriggerKeyword || "1p"
    const { command, searchText } = resolveSubcommand(query.Command ?? "", query.Search ?? "")

    // 1. Offline Password Generator works even when 1Password is locked or op CLI isn't installed
    if (command === "gen") {
      return { Results: buildGeneratorResults(searchText) }
    }

    // 2. Instant lock / cache clear command
    if (command === "lock") {
      return {
        Results: [
          {
            Id: "1p-cmd-lock",
            Title: i18nKey("action_lock_cache"),
            SubTitle: i18nKey("cmd_lock_desc"),
            Icon: UI_ICONS.lock,
            Score: 200,
            Actions: [
              {
                Name: i18nKey("action_lock_cache"),
                IsDefault: true,
                Icon: UI_ICONS.lock,
                Action: async (actionCtx) => {
                  store.lock()
                  cancelClipboardClearTimer()
                  await showToast(actionCtx, t("toast_locked"))
                }
              }
            ]
          }
        ]
      }
    }

    // 3. Explicit sync command
    if (command === "sync") {
      return {
        Results: [
          {
            Id: "1p-cmd-sync",
            Title: i18nKey("action_sync_now"),
            SubTitle: i18nKey("unlock_sub"),
            Icon: UI_ICONS.sync,
            Score: 200,
            Actions: [
              {
                Name: i18nKey("action_sync_now"),
                IsDefault: true,
                PreventHideAfterAction: true,
                Icon: UI_ICONS.sync,
                Action: async (actionCtx) => {
                  await triggerUnlockAndSync(actionCtx)
                }
              }
            ]
          }
        ]
      }
    }

    // 4. Inspect store state
    let state = store.getState(settings)

    if (state === "missing_cli") {
      return {
        Results: [
          {
            Id: "1p-missing-cli",
            Title: i18nKey("op_missing_title"),
            SubTitle: i18nKey("op_missing_sub"),
            Icon: UI_ICONS.warning,
            Score: 300,
            Actions: [
              {
                Name: i18nKey("op_missing_action"),
                IsDefault: true,
                Action: async () => {
                  await openExternalUri(OP_CLI_DOCS_URL)
                }
              }
            ]
          },
          ...buildGeneratorResults("").slice(0, 1)
        ]
      }
    }

    // Auto-unlock if user opted into it in settings
    if (state === "locked" && settings.autoUnlock) {
      try {
        await store.sync(settings)
      } catch {
        // Error state handled below
      }
      state = store.getState(settings)
    }

    if (state === "syncing") {
      return {
        Results: [
          {
            Id: "1p-syncing",
            Title: i18nKey("syncing_title"),
            SubTitle: i18nKey("syncing_sub"),
            Icon: UI_ICONS.sync,
            Score: 300
          }
        ]
      }
    }

    if (state === "error") {
      return {
        Results: [
          {
            Id: "1p-sync-error",
            Title: i18nKey("op_error_title"),
            SubTitle: store.getLastError() || t("unlock_sub"),
            Icon: UI_ICONS.warning,
            Score: 300,
            Actions: [
              {
                Name: i18nKey("op_error_retry"),
                IsDefault: true,
                PreventHideAfterAction: true,
                Icon: UI_ICONS.sync,
                Action: async (actionCtx) => {
                  await triggerUnlockAndSync(actionCtx)
                }
              },
              {
                Name: i18nKey("op_open_app"),
                Icon: APP_ICON,
                Action: async () => {
                  await open1PasswordApp()
                }
              }
            ]
          }
        ]
      }
    }

    if (state === "locked") {
      return { Results: buildLockedResults(trigger) }
    }

    // 5. Ready state: search in-memory metadata index
    const otpMode = command === "otp"
    let category: CategoryFilter = "all"
    if (command === "login") category = "login"
    else if (command === "otp") category = "otp"
    else if (command === "card") category = "card"
    else if (command === "note") category = "note"
    else if (command === "ssh") category = "ssh"
    else {
      const refCat = query.Refinements?.category as CategoryFilter | undefined
      if (refCat && ["all", "favorite", "login", "password", "ssh", "card", "note"].includes(refCat)) {
        category = refCat
      }
    }

    const vaultFilter = query.Refinements?.vault
    const hits = searchOpItems(store.getItems(), searchText, {
      category,
      vaultId: vaultFilter,
      limit: 40
    })

    const results: Result[] = hits.map(({ item, score }) => buildItemResult(item, score, otpMode))

    if (results.length === 0) {
      results.push({
        Id: "1p-empty-resync",
        Title: i18nKey("empty_results_title"),
        SubTitle: i18nKey("empty_results_sub"),
        Icon: UI_ICONS.sync,
        Score: 100,
        Actions: [
          {
            Name: i18nKey("action_sync_now"),
            IsDefault: true,
            PreventHideAfterAction: true,
            Icon: UI_ICONS.sync,
            Action: async (actionCtx) => {
              await triggerUnlockAndSync(actionCtx)
            }
          }
        ]
      })
    } else if (!searchText && !command) {
      // Offer quick sync/lock utility at bottom of default listing
      results.push({
        Id: "1p-quick-sync",
        Title: i18nKey("action_sync_now"),
        SubTitle: i18nKey("cmd_sync_desc"),
        Icon: UI_ICONS.sync,
        Score: 10,
        Group: i18nKey("group_actions"),
        GroupScore: 100,
        Actions: [
          {
            Name: i18nKey("action_sync_now"),
            IsDefault: true,
            PreventHideAfterAction: true,
            Icon: UI_ICONS.sync,
            Action: async (actionCtx) => {
              await triggerUnlockAndSync(actionCtx)
            }
          },
          {
            Name: i18nKey("action_lock_cache"),
            Hotkey: `${MOD}+L`,
            Icon: UI_ICONS.lock,
            Action: async (actionCtx) => {
              store.lock()
              cancelClipboardClearTimer()
              await showToast(actionCtx, t("toast_locked"))
            }
          }
        ]
      })
    }

    return {
      Results: results,
      Refinements: !command ? buildRefinements() : undefined
    }
  }
}
