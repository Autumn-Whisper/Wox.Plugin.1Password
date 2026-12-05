import { describe, expect, it } from "vitest"
import { resolveSubcommand, searchOpItems } from "../src/search"
import type { OpItemSummary } from "../src/types"

const mockItems: OpItemSummary[] = [
  {
    id: "1",
    title: "GitHub",
    category: "LOGIN",
    vault: { id: "v-personal", name: "Personal" },
    additionalInformation: "dev@example.com",
    urls: [{ href: "https://github.com/login", primary: true }],
    primaryUrl: "https://github.com/login",
    tags: ["code", "work"],
    favorite: true,
    updatedAt: "2026-12-02T00:00:00Z"
  },
  {
    id: "2",
    title: "OpenAI API Key",
    category: "API_CREDENTIAL",
    vault: { id: "v-work", name: "Work" },
    urls: [],
    tags: ["ai", "token"],
    favorite: false,
    updatedAt: "2026-12-01T00:00:00Z"
  },
  {
    id: "3",
    title: "Visa Platinum",
    category: "CREDIT_CARD",
    vault: { id: "v-personal", name: "Personal" },
    additionalInformation: "•••• 4242",
    urls: [],
    tags: ["finance"],
    favorite: false,
    updatedAt: "2026-11-20T00:00:00Z"
  }
]

describe("searchOpItems", () => {
  it("prioritizes favorites and matches across title, URL, username, tags, and vault", () => {
    const emptyHits = searchOpItems(mockItems, "")
    expect(emptyHits[0].item.id).toBe("1")

    expect(searchOpItems(mockItems, "github.com")[0].item.id).toBe("1")
    expect(searchOpItems(mockItems, "dev@example")[0].item.id).toBe("1")
    expect(searchOpItems(mockItems, "openai token")[0].item.id).toBe("2")
    expect(searchOpItems(mockItems, "4242")[0].item.id).toBe("3")
  })

  it("filters by category and vault", () => {
    expect(searchOpItems(mockItems, "", { category: "ssh" }).map((h) => h.item.id)).toEqual(["2"])
    expect(searchOpItems(mockItems, "", { category: "card" }).map((h) => h.item.id)).toEqual(["3"])
    expect(searchOpItems(mockItems, "", { vaultId: "v-work" }).map((h) => h.item.id)).toEqual(["2"])
  })

  it("resolves bare subcommands without requiring a trailing space", () => {
    expect(resolveSubcommand("", "otp")).toEqual({ command: "otp", searchText: "" })
    expect(resolveSubcommand("", "gen")).toEqual({ command: "gen", searchText: "" })
    expect(resolveSubcommand("", "gen 24")).toEqual({ command: "gen", searchText: "24" })
    expect(resolveSubcommand("", "ssh github")).toEqual({ command: "ssh", searchText: "github" })
    expect(resolveSubcommand("", "2fa aws")).toEqual({ command: "otp", searchText: "aws" })
    expect(resolveSubcommand("", "github")).toEqual({ command: "", searchText: "github" })
    expect(resolveSubcommand("otp", "aws")).toEqual({ command: "otp", searchText: "aws" })
  })

  it("does not produce noisy subsequence false positives for unrelated titles", () => {
    expect(searchOpItems(mockItems, "otp")).toEqual([])
    expect(searchOpItems(mockItems, "gen")).toEqual([])
  })
})
