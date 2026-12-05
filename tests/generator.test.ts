import { describe, expect, it } from "vitest"
import {
  generateAlnumPassword,
  generatePassphrase,
  generatePin,
  generateStrongPassword,
  parseGeneratorRequest
} from "../src/generator"

describe("offline CSPRNG password generator", () => {
  it("generates strong passwords containing all required character classes", () => {
    const pw = generateStrongPassword(24)
    expect(pw.value).toHaveLength(24)
    expect(/[A-Z]/.test(pw.value)).toBe(true)
    expect(/[a-z]/.test(pw.value)).toBe(true)
    expect(/[0-9]/.test(pw.value)).toBe(true)
    expect(/[!@#$%^&*\-_=+?]/.test(pw.value)).toBe(true)
    expect(pw.entropyBits).toBeGreaterThan(100)
  })

  it("generates alphanumeric passwords without symbols, passphrases, and numeric PINs", () => {
    const alnum = generateAlnumPassword(16)
    expect(alnum.value).toHaveLength(16)
    expect(/^[A-Za-z0-9]+$/.test(alnum.value)).toBe(true)

    const phrase = generatePassphrase(5)
    expect(phrase.value.split("-")).toHaveLength(5)
    expect(/\d/.test(phrase.value)).toBe(true)

    const pin = generatePin(6)
    expect(/^\d{6}$/.test(pin.value)).toBe(true)
  })

  it("parses custom numeric lengths safely", () => {
    expect(parseGeneratorRequest("32")).toEqual({ length: 32, words: 4, pinLength: 6 })
    expect(parseGeneratorRequest("6")).toEqual({ length: 8, words: 6, pinLength: 6 })
    expect(parseGeneratorRequest("")).toEqual({ length: 20, words: 4, pinLength: 6 })
  })
})
