import { randomInt } from "node:crypto"

const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ"
const LOWER = "abcdefghijkmnopqrstuvwxyz"
const DIGITS = "23456789"
const ALL_DIGITS = "0123456789"
const SYMBOLS = "!@#$%^&*-_=+?"

// Curated 128-word memorable dictionary (~7 bits per word) for offline passphrases
const WORDLIST = [
  "acorn", "amber", "anchor", "apex", "apricot", "arrow", "aspen", "atlas",
  "aurora", "autumn", "bamboo", "beacon", "berry", "birch", "blossom", "breeze",
  "bridge", "brook", "canyon", "cedar", "chalk", "cider", "citrus", "cliff",
  "cloud", "clover", "cobalt", "comet", "compass", "copper", "coral", "cosmos",
  "crane", "creek", "crimson", "crystal", "cypress", "dawn", "delta", "dune",
  "echo", "ember", "emerald", "falcon", "fern", "fjord", "flint", "flora",
  "forest", "frost", "galaxy", "garden", "garnet", "glacier", "granite", "grove",
  "harbor", "hazel", "horizon", "indigo", "iris", "island", "ivory", "jade",
  "jasper", "juniper", "kayak", "kelp", "lagoon", "lantern", "larch", "laurel",
  "lichen", "lilac", "linden", "lotus", "lunar", "maple", "marble", "meadow",
  "meteor", "mint", "mist", "moss", "nebula", "nectar", "nimbus", "north",
  "oak", "oasis", "obsidian", "ochre", "olive", "onyx", "opal", "orbit",
  "orchid", "osprey", "otter", "pebble", "pelican", "pepper", "petal", "pine",
  "plume", "polaris", "prism", "quartz", "raven", "reef", "ridge", "river",
  "robin", "saffron", "sage", "sierra", "silver", "solstice", "spark", "spruce",
  "summit", "timber", "topaz", "velvet", "verbena", "violet", "willow", "zephyr"
]

function shuffleChars(chars: string[]): string[] {
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    const tmp = chars[i]
    chars[i] = chars[j]
    chars[j] = tmp
  }
  return chars
}

function pick(alphabet: string): string {
  return alphabet[randomInt(alphabet.length)]
}

export interface GeneratedPasswordCandidate {
  kind: "strong" | "alnum" | "passphrase" | "pin"
  value: string
  length: number
  words?: number
  entropyBits: number
}

export function generateStrongPassword(length = 20): GeneratedPasswordCandidate {
  const clamped = Math.max(8, Math.min(128, Math.floor(length)))
  const pool = UPPER + LOWER + DIGITS + SYMBOLS
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS), pick(SYMBOLS)]
  while (chars.length < clamped) {
    chars.push(pick(pool))
  }
  const value = shuffleChars(chars).join("")
  return {
    kind: "strong",
    value,
    length: clamped,
    entropyBits: Math.round(clamped * Math.log2(pool.length))
  }
}

export function generateAlnumPassword(length = 20): GeneratedPasswordCandidate {
  const clamped = Math.max(8, Math.min(128, Math.floor(length)))
  const pool = UPPER + LOWER + DIGITS
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS)]
  while (chars.length < clamped) {
    chars.push(pick(pool))
  }
  const value = shuffleChars(chars).join("")
  return {
    kind: "alnum",
    value,
    length: clamped,
    entropyBits: Math.round(clamped * Math.log2(pool.length))
  }
}

export function generatePassphrase(words = 4): GeneratedPasswordCandidate {
  const clampedWords = Math.max(3, Math.min(10, Math.floor(words)))
  const chosen: string[] = []
  for (let i = 0; i < clampedWords; i++) {
    chosen.push(WORDLIST[randomInt(WORDLIST.length)])
  }
  const digitIdx = randomInt(clampedWords)
  chosen[digitIdx] = `${chosen[digitIdx]}${randomInt(10)}`
  const value = chosen.join("-")
  return {
    kind: "passphrase",
    value,
    length: value.length,
    words: clampedWords,
    entropyBits: Math.round(clampedWords * Math.log2(WORDLIST.length) + Math.log2(10 * clampedWords))
  }
}

export function generatePin(length = 6): GeneratedPasswordCandidate {
  const clamped = Math.max(4, Math.min(12, Math.floor(length)))
  let value = ""
  for (let i = 0; i < clamped; i++) {
    value += pick(ALL_DIGITS)
  }
  return {
    kind: "pin",
    value,
    length: clamped,
    entropyBits: Math.round(clamped * Math.log2(10))
  }
}

export function parseGeneratorRequest(searchText: string): { length: number; words: number; pinLength: number } {
  const match = searchText.trim().match(/^(\d{1,3})$/)
  if (match) {
    const n = Number.parseInt(match[1], 10)
    return {
      length: Math.max(8, Math.min(128, n)),
      words: Math.max(3, Math.min(10, n <= 10 ? n : 4)),
      pinLength: Math.max(4, Math.min(12, n <= 12 ? n : 6))
    }
  }
  return { length: 20, words: 4, pinLength: 6 }
}
