import { describe, expect, it } from "vitest"
import {
  build1PasswordDeepLink,
  extractItemFieldValue,
  parseOpAccountList,
  parseOpItemList
} from "../src/opClient"
import type { OpItemDetail } from "../src/types"

describe("opClient parsers & extractors", () => {
  it("parses op item list JSON and resolves primary URL", () => {
    const raw = JSON.stringify([
      {
        id: "item-1",
        title: "GitHub",
        category: "LOGIN",
        vault: { id: "vlt-1", name: "Personal" },
        additional_information: "octocat@example.com",
        urls: [
          { label: "docs", primary: false, href: "https://docs.github.com" },
          { label: "website", primary: true, href: "https://github.com/login" }
        ],
        tags: ["dev", "git"],
        favorite: true,
        updated_at: "2026-12-01T00:00:00Z"
      }
    ])

    const items = parseOpItemList(raw)
    expect(items).toHaveLength(1)
    expect(items[0].primaryUrl).toBe("https://github.com/login")
    expect(items[0].additionalInformation).toBe("octocat@example.com")
    expect(items[0].favorite).toBe(true)
    expect(items[0].tags).toEqual(["dev", "git"])
  })

  it("extracts password, username, card, ssh, api credential, and localized fields", () => {
    const loginDetail: OpItemDetail = {
      id: "1",
      title: "GitHub",
      category: "LOGIN",
      vault: { id: "v", name: "Personal" },
      fields: [
        { id: "username", purpose: "USERNAME", label: "用户名", value: "alice" },
        { id: "password", purpose: "PASSWORD", type: "CONCEALED", label: "密码", value: "s3cr3t!" }
      ]
    }
    expect(extractItemFieldValue(loginDetail, "username")).toBe("alice")
    expect(extractItemFieldValue(loginDetail, "password")).toBe("s3cr3t!")

    const sshDetail: OpItemDetail = {
      id: "2",
      title: "Prod SSH",
      category: "SSH_KEY",
      vault: { id: "v", name: "Dev" },
      fields: [
        { id: "public_key", label: "public key", value: "ssh-ed25519 AAAA..." },
        { id: "private_key", type: "CONCEALED", label: "private key", value: "-----BEGIN OPENSSH PRIVATE KEY-----" }
      ]
    }
    expect(extractItemFieldValue(sshDetail, "public_key")).toContain("ssh-ed25519")
    expect(extractItemFieldValue(sshDetail, "private_key")).toContain("OPENSSH PRIVATE KEY")

    const cardDetail: OpItemDetail = {
      id: "3",
      title: "Visa",
      category: "CREDIT_CARD",
      vault: { id: "v", name: "Personal" },
      fields: [
        { id: "ccnum", label: "number", value: "4111111111111111" },
        { id: "cvv", type: "CONCEALED", label: "verification number", value: "123" }
      ]
    }
    expect(extractItemFieldValue(cardDetail, "card_number")).toBe("4111111111111111")
    expect(extractItemFieldValue(cardDetail, "cvv")).toBe("123")
  })

  it("builds valid 1Password 8 native deep links", () => {
    const accounts = parseOpAccountList(
      JSON.stringify([
        {
          url: "https://my.1password.com",
          email: "user@example.com",
          user_uuid: "USR1",
          account_uuid: "ACC1",
          shorthand: "my"
        }
      ])
    )
    const link = build1PasswordDeepLink(
      {
        id: "ITEM1",
        title: "GitHub",
        category: "LOGIN",
        vault: { id: "VLT1", name: "Personal" },
        urls: [],
        tags: [],
        favorite: false,
        updatedAt: ""
      },
      accounts[0]
    )
    expect(link).toBe("onepassword://open/i?a=ACC1&v=VLT1&i=ITEM1&h=my.1password.com")
  })
})
