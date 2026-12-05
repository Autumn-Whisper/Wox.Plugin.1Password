# Wox.Plugin.1Password

A native [Wox](https://github.com/Wox-launcher/Wox) v2 plugin for **1Password** powered by the official **1Password CLI (`op`)** and Desktop App biometric unlock (Touch ID / Windows Hello).

## Screenshots

| Overview | Search & Metadata Preview |
| --- | --- |
| ![Overview](./screenshots/overview.png) | ![Preview](./screenshots/preview.png) |

| 2FA / OTP Quick Copy | SSH Keys & API Credentials |
| --- | --- |
| ![OTP](./screenshots/otp.png) | ![SSH](./screenshots/ssh.png) |

| Offline Password Generator |
| --- |
| ![Password Generator](./screenshots/generator.png) |

## Security Model

- **Zero secrets on disk or in logs**: Only non-secret metadata (`id`, `title`, `category`, `vault`, `urls`, `tags`) is held in memory with configurable TTL (default 30 min) and instant `1p lock` wipe.
- **On-demand secret fetch**: Passwords, 2FA OTP codes, CVVs, private keys, and notes are retrieved via `op item get` only when you explicitly invoke a copy action.
- **Concealed clipboard (macOS)**: Secrets are written via `stdin` (never `argv`) to `NSPasteboard` with `org.nspasteboard.ConcealedType` and `org.nspasteboard.TransientType` so clipboard history managers ignore them.
- **Verified auto-clear**: Optional clipboard auto-clear (default 30s) verifies the SHA-256 hash before clearing so newer clipboard entries are never overwritten.
- **No accidental Touch ID popups**: Triggered only via `1p` (no global `*` trigger) and manual unlock by default.

## Installation

### From Wox Plugin Store
```text
wpm install 1Password
```

### Manual Installation
1. Download `wox.plugin.1password.wox` from the [Latest Release](https://github.com/Autumn-Whisper/Wox.Plugin.1Password/releases/latest).
2. Drag and drop `wox.plugin.1password.wox` into Wox (or open it with Wox).

## Prerequisites

1. Install **1Password 8** and **1Password CLI (`op`)**:
   ```bash
   brew install --cask 1password
   brew install 1password-cli
   ```
2. In 1Password Desktop App: **Settings → Developer → Integrate with 1Password CLI** (enable biometric unlock).

## Commands

| Query | Description |
| --- | --- |
| `1p [query]` | Search all vaults (or unlock & sync when locked) |
| `1p login [query]` (`l`) | Search Login items |
| `1p otp [query]` (`2fa`) | Quick-copy 2FA One-Time Passwords on `Enter` |
| `1p card [query]` (`c`) | Search Credit Cards & Bank Accounts |
| `1p note [query]` (`n`) | Search Secure Notes & Documents |
| `1p ssh [query]` (`api`) | Search SSH Keys, API Credentials & Servers |
| `1p gen [length]` (`g`) | Offline CSPRNG Password / Passphrase / PIN Generator |
| `1p sync` (`r`) | Re-sync item index from 1Password |
| `1p lock` | Clear in-memory metadata cache immediately |

## Development

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build          # Bundles to dist/
pnpm install:wox    # Builds & installs to ~/.wox/wox-user/plugins/wox.plugin.1password
pnpm package        # Builds wox.plugin.1password.wox
```

## License

[GNU AGPL-3.0](./LICENSE)
