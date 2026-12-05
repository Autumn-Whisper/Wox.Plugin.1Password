import type { OpItemSummary } from "./types"

export type CategoryFilter = "all" | "login" | "otp" | "card" | "note" | "ssh" | "password" | "favorite"

const COMMAND_ALIAS_MAP: Record<string, string> = {
  login: "login",
  logins: "login",
  otp: "otp",
  "2fa": "otp",
  totp: "otp",
  code: "otp",
  card: "card",
  bank: "card",
  note: "note",
  notes: "note",
  doc: "note",
  ssh: "ssh",
  key: "ssh",
  api: "ssh",
  dev: "ssh",
  gen: "gen",
  pass: "gen",
  pw: "gen",
  sync: "sync",
  refresh: "sync",
  unlock: "sync",
  lock: "lock",
  clear: "lock"
}

/**
 * Resolves Wox subcommands even when the user hasn't typed a trailing space yet
 * (e.g. `1p gen`, `1p otp`, `1p ssh`) or typed an alias before Wox tokenized it.
 */
export function resolveSubcommand(rawCommand: string, rawSearch: string): { command: string; searchText: string } {
  const cmd = rawCommand.trim().toLowerCase()
  const search = rawSearch.trim()
  if (cmd) {
    return { command: COMMAND_ALIAS_MAP[cmd] ?? cmd, searchText: search }
  }
  if (!search) {
    return { command: "", searchText: "" }
  }
  const spaceIdx = search.search(/\s/)
  const firstToken = (spaceIdx === -1 ? search : search.slice(0, spaceIdx)).toLowerCase()
  const mapped = COMMAND_ALIAS_MAP[firstToken]
  if (mapped) {
    return {
      command: mapped,
      searchText: spaceIdx === -1 ? "" : search.slice(spaceIdx).trim()
    }
  }
  return { command: "", searchText: search }
}

const CARD_CATEGORIES = new Set(["CREDIT_CARD", "BANK_ACCOUNT"])
const NOTE_CATEGORIES = new Set(["SECURE_NOTE", "DOCUMENT", "IDENTITY", "SOFTWARE_LICENSE", "MEMBERSHIP", "PASSPORT", "DRIVER_LICENSE"])
const DEV_CATEGORIES = new Set(["SSH_KEY", "API_CREDENTIAL", "SERVER", "DATABASE", "WIRELESS_ROUTER"])

function extractHost(url?: string): string {
  if (!url) return ""
  try {
    return new URL(url.startsWith("http") ? url : `https://${url}`).hostname.replace(/^www\./, "").toLowerCase()
  } catch {
    return url.toLowerCase()
  }
}

function matchesAcronym(needle: string, rawTitle: string): boolean {
  if (needle.length < 2) return false
  const initials = rawTitle
    .split(/[\s\-_/—·()]+/)
    .filter(Boolean)
    .map((w) => w[0].toLowerCase())
    .join("")
  return initials.startsWith(needle)
}

export function matchesCategoryFilter(item: OpItemSummary, filter: CategoryFilter): boolean {
  const cat = item.category.toUpperCase()
  switch (filter) {
    case "all":
      return true
    case "favorite":
      return item.favorite
    case "login":
    case "otp":
      return cat === "LOGIN"
    case "password":
      return cat === "PASSWORD" || cat === "LOGIN"
    case "card":
      return CARD_CATEGORIES.has(cat)
    case "note":
      return NOTE_CATEGORIES.has(cat)
    case "ssh":
      return DEV_CATEGORIES.has(cat)
  }
}

export function scoreOpItem(query: string, item: OpItemSummary): number {
  const trimmed = query.trim().toLowerCase()
  if (!trimmed) {
    let base = item.favorite ? 120 : 80
    if (item.category === "LOGIN") base += 15
    return base
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean)
  const title = item.title.toLowerCase()
  const extra = (item.additionalInformation ?? "").toLowerCase()
  const vault = item.vault.name.toLowerCase()
  const tags = item.tags.join(" ").toLowerCase()
  const hosts = item.urls.map((u) => extractHost(u.href)).join(" ")
  const rawUrls = item.urls.map((u) => u.href.toLowerCase()).join(" ")
  const category = item.category.toLowerCase().replace(/_/g, " ")

  let total = 0
  for (const token of tokens) {
    let best = 0
    if (title === token) best = Math.max(best, 130)
    else if (title.startsWith(token)) best = Math.max(best, 100)
    else if (title.includes(token)) best = Math.max(best, 78)
    else if (matchesAcronym(token, item.title)) best = Math.max(best, 44)

    if (hosts && hosts.includes(token)) best = Math.max(best, 88)
    if (extra && extra.includes(token)) best = Math.max(best, 72)
    if (rawUrls && rawUrls.includes(token)) best = Math.max(best, 52)
    if (tags && tags.includes(token)) best = Math.max(best, 64)
    if (vault && vault.includes(token)) best = Math.max(best, 48)
    if (category && category.includes(token)) best = Math.max(best, 42)

    if (best === 0) {
      return 0
    }
    total += best
  }

  let score = Math.round(total / tokens.length)
  if (tokens.length > 1 && title.includes(trimmed)) {
    score += 25
  }
  if (item.favorite) {
    score += 18
  }
  if (item.category === "LOGIN") {
    score += 8
  }
  return score
}

export function searchOpItems(
  items: OpItemSummary[],
  query: string,
  options: { category?: CategoryFilter; vaultId?: string; limit?: number } = {}
): Array<{ item: OpItemSummary; score: number }> {
  const category = options.category ?? "all"
  const vaultId = options.vaultId && options.vaultId !== "all" ? options.vaultId : undefined
  const limit = options.limit ?? 40

  const scored: Array<{ item: OpItemSummary; score: number }> = []
  for (const item of items) {
    if (!matchesCategoryFilter(item, category)) continue
    if (vaultId && item.vault.id !== vaultId) continue

    const score = scoreOpItem(query, item)
    if (score <= 0) continue
    scored.push({ item, score })
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    if (a.item.favorite !== b.item.favorite) return a.item.favorite ? -1 : 1
    return (b.item.updatedAt || "").localeCompare(a.item.updatedAt || "")
  })

  return scored.slice(0, limit)
}
