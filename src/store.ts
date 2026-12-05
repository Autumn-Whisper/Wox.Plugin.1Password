import { fetchOpAccounts, fetchOpItems, isOpCliInstalled } from "./opClient"
import type { OnePasswordSettings, OpAccount, OpItemSummary, OpVaultRef, SyncState } from "./types"

/**
 * Strictly in-memory store for 1Password non-secret item metadata.
 * - Never writes item data or secrets to disk.
 * - Deduplicates concurrent sync calls so Touch ID is never prompted twice simultaneously.
 * - Respects configurable TTL and exposes instant `lock()` wipe.
 */
export class OnePasswordMemoryStore {
  private state: SyncState = "locked"
  private items: OpItemSummary[] = []
  private vaults: OpVaultRef[] = []
  private accounts: OpAccount[] = []
  private syncedAt = 0
  private lastError = ""
  private inFlightSync: Promise<OpItemSummary[]> | null = null

  getState(settings: OnePasswordSettings): SyncState {
    if (!isOpCliInstalled(settings) && !settings.opExecutablePath.trim()) {
      return "missing_cli"
    }
    if (this.inFlightSync) {
      return "syncing"
    }
    if (this.state === "ready" && this.isExpired(settings)) {
      this.lock()
      return "locked"
    }
    return this.state
  }

  isExpired(settings: OnePasswordSettings): boolean {
    if (this.syncedAt <= 0) {
      return true
    }
    const ttlMin = Math.max(1, Math.min(1440, settings.cacheTtlMinutes || 30))
    return Date.now() - this.syncedAt > ttlMin * 60_000
  }

  getItems(): OpItemSummary[] {
    return this.items
  }

  getVaults(): OpVaultRef[] {
    return this.vaults
  }

  getPrimaryAccount(settings: OnePasswordSettings): OpAccount | undefined {
    const filter = settings.account.trim().toLowerCase()
    if (filter) {
      return (
        this.accounts.find(
          (a) =>
            a.accountUuid.toLowerCase() === filter ||
            a.shorthand?.toLowerCase() === filter ||
            a.email.toLowerCase() === filter ||
            a.url.toLowerCase().includes(filter)
        ) ?? this.accounts[0]
      )
    }
    return this.accounts[0]
  }

  getLastError(): string {
    return this.lastError
  }

  getSyncedAt(): number {
    return this.syncedAt
  }

  lock(): void {
    this.items = []
    this.vaults = []
    this.accounts = []
    this.syncedAt = 0
    this.lastError = ""
    this.state = "locked"
  }

  /**
   * Authorizes via `op` CLI (Touch ID / Desktop Integration) and refreshes non-secret item metadata.
   */
  async sync(settings: OnePasswordSettings): Promise<OpItemSummary[]> {
    if (this.inFlightSync) {
      return this.inFlightSync
    }

    this.state = "syncing"
    this.lastError = ""

    this.inFlightSync = (async () => {
      try {
        const [items, accounts] = await Promise.all([
          fetchOpItems(settings),
          fetchOpAccounts(settings)
        ])

        const vaultMap = new Map<string, OpVaultRef>()
        for (const item of items) {
          if (item.vault.id && !vaultMap.has(item.vault.id)) {
            vaultMap.set(item.vault.id, item.vault)
          }
        }

        this.items = items
        this.vaults = Array.from(vaultMap.values()).sort((a, b) => a.name.localeCompare(b.name))
        this.accounts = accounts
        this.syncedAt = Date.now()
        this.state = "ready"
        this.lastError = ""
        return items
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (msg === "OP_CLI_NOT_FOUND") {
          this.state = "missing_cli"
          this.lastError = ""
        } else {
          this.state = "error"
          this.lastError = msg
        }
        throw err
      } finally {
        this.inFlightSync = null
      }
    })()

    return this.inFlightSync
  }
}
