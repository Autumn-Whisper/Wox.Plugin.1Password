import { execFile, spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { promisify } from "node:util"
import type {
  OnePasswordSettings,
  OpAccount,
  OpItemDetail,
  OpItemField,
  OpItemSummary,
  OpItemUrl
} from "./types"

const execFileAsync = promisify(execFile)

function getCandidateOpPaths(platform: NodeJS.Platform = process.platform, home: string = homedir()): string[] {
  if (platform === "darwin") {
    return [
      "/opt/homebrew/bin/op",
      "/usr/local/bin/op",
      "/usr/bin/op",
      join(home, ".local", "bin", "op"),
      "op"
    ]
  }
  if (platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || join(home, "AppData", "Local")
    const programFiles = process.env.ProgramFiles || "C:\\Program Files"
    return [
      join(localAppData, "Microsoft", "WinGet", "Links", "op.exe"),
      join(programFiles, "1Password CLI", "op.exe"),
      "op.exe",
      "op"
    ]
  }
  return [
    "/usr/bin/op",
    "/usr/local/bin/op",
    "/snap/bin/op",
    join(home, ".local", "bin", "op"),
    "op"
  ]
}

export function resolveOpExecutable(customPath?: string, platform: NodeJS.Platform = process.platform): string | null {
  const trimmed = customPath?.trim()
  if (trimmed) {
    return existsSync(trimmed) ? trimmed : trimmed
  }
  for (const candidate of getCandidateOpPaths(platform)) {
    if (candidate.includes("/") || candidate.includes("\\")) {
      if (existsSync(candidate)) {
        return candidate
      }
    }
  }
  return null
}

function buildOpEnv(stripProxy = false): NodeJS.ProcessEnv {
  const extraPath =
    process.platform === "darwin"
      ? "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
      : process.platform === "linux"
        ? "/usr/local/bin:/usr/bin:/bin:/snap/bin"
        : ""
  const currentPath = process.env.PATH ?? ""
  const sep = process.platform === "win32" ? ";" : ":"
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: extraPath ? `${extraPath}${sep}${currentPath}` : currentPath,
    OP_BIOMETRIC_UNLOCK_ENABLED: "true"
  }
  if (stripProxy) {
    for (const key of [
      "HTTP_PROXY",
      "HTTPS_PROXY",
      "ALL_PROXY",
      "http_proxy",
      "https_proxy",
      "all_proxy",
      "SSL_CERT_FILE",
      "CURL_CA_BUNDLE",
      "NODE_EXTRA_CA_CERTS"
    ]) {
      delete env[key]
    }
  }
  return env
}

export async function runOp(
  args: string[],
  settings: OnePasswordSettings,
  timeoutMs = 45_000
): Promise<string> {
  const exe = resolveOpExecutable(settings.opExecutablePath) ?? "op"
  const finalArgs = [...args]
  if (settings.account.trim()) {
    finalArgs.push("--account", settings.account.trim())
  }

  const execOnce = async (stripProxy: boolean): Promise<string> => {
    const { stdout } = await execFileAsync(exe, finalArgs, {
      env: buildOpEnv(stripProxy),
      timeout: timeoutMs,
      maxBuffer: 16 * 1024 * 1024
    })
    return stdout
  }

  try {
    return await execOnce(false)
  } catch (err) {
    const error = err as { code?: string; stderr?: string; message?: string }
    if (error.code === "ENOENT") {
      throw new Error("OP_CLI_NOT_FOUND")
    }
    const rawMsg = error.stderr || error.message || ""
    // Retry cleanly without stale proxy env vars when a dead local proxy refuses connections
    if (/proxyconnect.*connection refused/i.test(rawMsg)) {
      try {
        return await execOnce(true)
      } catch (retryErr) {
        const retryError = retryErr as { stderr?: string; message?: string }
        const retryMsg = (retryError.stderr || retryError.message || "1Password CLI error")
          .replace(/^\[ERROR\]\s*\d{4}\/\d{2}\/\d{2}\s+\d{2}:\d{2}:\d{2}\s*/i, "")
          .trim()
        throw new Error(retryMsg || "1Password CLI command failed")
      }
    }
    const cleanStderr = rawMsg
      .replace(/^\[ERROR\]\s*\d{4}\/\d{2}\/\d{2}\s+\d{2}:\d{2}:\d{2}\s*/i, "")
      .trim()
    throw new Error(cleanStderr || "1Password CLI command failed")
  }
}

export function isOpCliInstalled(settings: OnePasswordSettings): boolean {
  return resolveOpExecutable(settings.opExecutablePath) !== null
}

interface RawOpAccount {
  url?: string
  email?: string
  user_uuid?: string
  account_uuid?: string
  shorthand?: string
}

interface RawOpItemSummary {
  id?: string
  title?: string
  category?: string
  vault?: { id?: string; name?: string }
  additional_information?: string
  urls?: Array<{ label?: string; primary?: boolean; href?: string }>
  tags?: string[]
  favorite?: boolean
  updated_at?: string
}

export function parseOpAccountList(rawJson: string): OpAccount[] {
  const parsed = JSON.parse(rawJson) as RawOpAccount[]
  if (!Array.isArray(parsed)) {
    return []
  }
  return parsed
    .filter((a) => Boolean(a.account_uuid))
    .map((a) => ({
      url: a.url ?? "",
      email: a.email ?? "",
      userUuid: a.user_uuid ?? "",
      accountUuid: a.account_uuid!,
      shorthand: a.shorthand
    }))
}

export function parseOpItemList(rawJson: string): OpItemSummary[] {
  const parsed = JSON.parse(rawJson) as RawOpItemSummary[]
  if (!Array.isArray(parsed)) {
    return []
  }
  return parsed
    .filter((item) => Boolean(item.id))
    .map((item) => {
      const urls: OpItemUrl[] = Array.isArray(item.urls)
        ? item.urls
            .filter((u): u is { label?: string; primary?: boolean; href: string } => typeof u?.href === "string" && u.href.trim().length > 0)
            .map((u) => ({ label: u.label, primary: u.primary, href: u.href.trim() }))
        : []
      const primaryUrl = urls.find((u) => u.primary)?.href ?? urls[0]?.href
      return {
        id: item.id!,
        title: (item.title ?? "").trim() || "(Untitled)",
        category: (item.category ?? "OTHER").trim().toUpperCase(),
        vault: {
          id: item.vault?.id ?? "",
          name: item.vault?.name ?? "Vault"
        },
        additionalInformation: item.additional_information?.trim() || undefined,
        urls,
        primaryUrl,
        tags: Array.isArray(item.tags) ? item.tags.filter((x): x is string => typeof x === "string") : [],
        favorite: Boolean(item.favorite),
        updatedAt: item.updated_at ?? ""
      }
    })
}

export async function fetchOpAccounts(settings: OnePasswordSettings): Promise<OpAccount[]> {
  try {
    const out = await runOp(["account", "list", "--format", "json"], { ...settings, account: "" }, 15_000)
    return parseOpAccountList(out)
  } catch {
    return []
  }
}

export async function fetchOpItems(settings: OnePasswordSettings): Promise<OpItemSummary[]> {
  const out = await runOp(["item", "list", "--format", "json"], settings, 60_000)
  return parseOpItemList(out)
}

export async function fetchOpItemDetail(
  itemId: string,
  vaultId: string,
  settings: OnePasswordSettings
): Promise<OpItemDetail> {
  const args = ["item", "get", itemId, "--reveal", "--format", "json"]
  if (vaultId) {
    args.push("--vault", vaultId)
  }
  const out = await runOp(args, settings, 30_000)
  const raw = JSON.parse(out) as {
    id?: string
    title?: string
    category?: string
    vault?: { id?: string; name?: string }
    fields?: OpItemField[]
  }
  return {
    id: raw.id ?? itemId,
    title: raw.title ?? "",
    category: (raw.category ?? "").toUpperCase(),
    vault: {
      id: raw.vault?.id ?? vaultId,
      name: raw.vault?.name ?? ""
    },
    fields: Array.isArray(raw.fields) ? raw.fields : []
  }
}

export async function fetchOpItemOtp(
  itemId: string,
  vaultId: string,
  settings: OnePasswordSettings
): Promise<string | null> {
  const args = ["item", "get", itemId, "--otp"]
  if (vaultId) {
    args.push("--vault", vaultId)
  }
  try {
    const out = await runOp(args, settings, 30_000)
    const code = out.trim()
    return code || null
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (/no one-time password|not found|doesn't have/i.test(msg)) {
      return null
    }
    throw err
  }
}

export type FieldLookupKind =
  | "password"
  | "username"
  | "note"
  | "card_number"
  | "cvv"
  | "public_key"
  | "private_key"
  | "credential"
  | "primary_secret"

/**
 * Extracts a specific field value from a decrypted `OpItemDetail` using 1Password's
 * structured `purpose`, `id`, `type`, and multilingual `label` fallback rules.
 */
export function extractItemFieldValue(detail: OpItemDetail, kind: FieldLookupKind): string | null {
  const fields = detail.fields.filter((f) => typeof f.value === "string" && f.value.length > 0)

  const byPurpose = (p: string) => fields.find((f) => f.purpose?.toUpperCase() === p)?.value
  const byId = (...ids: string[]) =>
    fields.find((f) => f.id && ids.includes(f.id.toLowerCase()))?.value
  const byLabel = (re: RegExp) =>
    fields.find((f) => f.label && re.test(f.label))?.value
  const firstConcealed = () =>
    fields.find((f) => f.type?.toUpperCase() === "CONCEALED")?.value

  switch (kind) {
    case "password":
      return (
        byPurpose("PASSWORD") ??
        byId("password") ??
        byLabel(/^(password|passcode|密码|パスワード|비밀번호|пароль|senha|contraseña)$/i) ??
        firstConcealed() ??
        null
      )

    case "username":
      return (
        byPurpose("USERNAME") ??
        byId("username", "email") ??
        byLabel(/^(username|email|e-mail|account|login|用户名|邮箱|账号|ユーザー名|사용자|логин|usuário|usuario)$/i) ??
        null
      )

    case "note":
      return (
        byPurpose("NOTES") ??
        byId("notesplain", "notes") ??
        byLabel(/^(notes|note|备注|笔记|メモ|메모)$/i) ??
        null
      )

    case "card_number":
      return byId("ccnum", "card_number") ?? byLabel(/(card\s*number|卡号|カード番号)/i) ?? null

    case "cvv":
      return byId("cvv", "csc") ?? byLabel(/(cvv|cvc|verification|security\s*code|安全码)/i) ?? null

    case "public_key":
      return byId("public_key") ?? byLabel(/(public\s*key|公钥|公開鍵)/i) ?? null

    case "private_key":
      return byId("private_key") ?? byLabel(/(private\s*key|私钥|秘密鍵)/i) ?? firstConcealed() ?? null

    case "credential":
      return (
        byId("credential", "token", "api_key", "secret_key", "password") ??
        byLabel(/(credential|token|api\s*key|secret|凭据|密钥)/i) ??
        firstConcealed() ??
        null
      )

    case "primary_secret":
      return (
        byPurpose("PASSWORD") ??
        firstConcealed() ??
        byPurpose("NOTES") ??
        fields[0]?.value ??
        null
      )
  }
}

export function build1PasswordDeepLink(item: OpItemSummary, account?: OpAccount): string {
  const params = new URLSearchParams()
  if (account?.accountUuid) {
    params.set("a", account.accountUuid)
  }
  if (item.vault.id) {
    params.set("v", item.vault.id)
  }
  params.set("i", item.id)
  if (account?.url) {
    try {
      const host = new URL(account.url.startsWith("http") ? account.url : `https://${account.url}`).hostname
      if (host) {
        params.set("h", host)
      }
    } catch {
      // ignore invalid account url
    }
  }
  return `onepassword://open/i?${params.toString()}`
}

function spawnDetached(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const child = spawn(command, args, { detached: true, stdio: "ignore" })
      child.once("error", reject)
      child.unref()
      setImmediate(resolve)
    } catch (err) {
      reject(err)
    }
  })
}

export async function openExternalUri(uri: string): Promise<void> {
  if (process.platform === "darwin") {
    await spawnDetached("open", [uri])
    return
  }
  if (process.platform === "win32") {
    await spawnDetached("cmd", ["/c", "start", "", uri])
    return
  }
  await spawnDetached("xdg-open", [uri])
}

export async function open1PasswordApp(): Promise<void> {
  if (process.platform === "darwin") {
    await spawnDetached("open", ["-a", "1Password"])
    return
  }
  await openExternalUri("onepassword://")
}
