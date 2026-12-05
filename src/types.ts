export type DefaultLoginAction = "copy_password" | "open_in_app" | "open_and_copy"

export interface OnePasswordSettings {
  defaultLoginAction: DefaultLoginAction
  autoUnlock: boolean
  concealClipboard: boolean
  clearClipboardSeconds: number
  cacheTtlMinutes: number
  account: string
  opExecutablePath: string
}

export const DEFAULT_SETTINGS: OnePasswordSettings = {
  defaultLoginAction: "copy_password",
  autoUnlock: false,
  concealClipboard: true,
  clearClipboardSeconds: 30,
  cacheTtlMinutes: 30,
  account: "",
  opExecutablePath: ""
}

export interface OpAccount {
  url: string
  email: string
  userUuid: string
  accountUuid: string
  shorthand?: string
}

export interface OpVaultRef {
  id: string
  name: string
}

export interface OpItemUrl {
  label?: string
  primary?: boolean
  href: string
}

/**
 * Non-secret metadata returned by `op item list --format json`.
 * Never contains passwords, private keys, CVVs, or TOTP secrets.
 */
export interface OpItemSummary {
  id: string
  title: string
  category: string
  vault: OpVaultRef
  additionalInformation?: string
  urls: OpItemUrl[]
  primaryUrl?: string
  tags: string[]
  favorite: boolean
  updatedAt: string
}

export interface OpItemField {
  id?: string
  type?: string
  purpose?: string
  label?: string
  value?: string
  reference?: string
  totp?: string
  section?: {
    id?: string
    label?: string
  }
}

export interface OpItemDetail {
  id: string
  title: string
  category: string
  vault: OpVaultRef
  fields: OpItemField[]
}

export type SyncState = "locked" | "syncing" | "ready" | "missing_cli" | "error"
