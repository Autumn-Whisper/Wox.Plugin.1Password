import type { WoxImage } from "@wox-launcher/wox-plugin"

export const APP_ICON: WoxImage = {
  ImageType: "relative",
  ImageData: "images/app.png"
}

function svgBox(bg: string, inner: string): WoxImage {
  return {
    ImageType: "svg",
    ImageData: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="6" y="6" width="52" height="52" rx="14" fill="${bg}" fill-opacity="0.16"/>${inner}</svg>`
  }
}

export const CATEGORY_ICONS: Record<string, WoxImage> = {
  LOGIN: svgBox(
    "#0a84ff",
    `<circle cx="25" cy="32" r="8" fill="none" stroke="#0a84ff" stroke-width="3.4"/><path d="M33 32h15M42 32v6M47 32v4" stroke="#0a84ff" stroke-width="3.4" stroke-linecap="round"/>`
  ),
  PASSWORD: svgBox(
    "#6366f1",
    `<rect x="17" y="29" width="30" height="19" rx="4" fill="none" stroke="#6366f1" stroke-width="3.2"/><path d="M23 29v-5a9 9 0 0 1 18 0v5" fill="none" stroke="#6366f1" stroke-width="3.2"/><circle cx="32" cy="38.5" r="2.5" fill="#6366f1"/>`
  ),
  API_CREDENTIAL: svgBox(
    "#10b981",
    `<path d="M24 23l-9 9 9 9M40 23l9 9-9 9M35 19l-6 26" fill="none" stroke="#10b981" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`
  ),
  SSH_KEY: svgBox(
    "#14b8a6",
    `<rect x="15" y="18" width="34" height="28" rx="4" fill="none" stroke="#14b8a6" stroke-width="3.2"/><path d="M22 27l5 5-5 5M31 37h10" fill="none" stroke="#14b8a6" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`
  ),
  SECURE_NOTE: svgBox(
    "#f59e0b",
    `<path d="M20 16h18l8 8v24a2 2 0 0 1-2 2H20a2 2 0 0 1-2-2V18a2 2 0 0 1 2-2z" fill="none" stroke="#f59e0b" stroke-width="3.2" stroke-linejoin="round"/><path d="M24 30h16M24 37h12" stroke="#f59e0b" stroke-width="3" stroke-linecap="round"/>`
  ),
  CREDIT_CARD: svgBox(
    "#ec4899",
    `<rect x="14" y="20" width="36" height="24" rx="4" fill="none" stroke="#ec4899" stroke-width="3.2"/><path d="M14 28h36M21 37h8" stroke="#ec4899" stroke-width="3.2" stroke-linecap="round"/>`
  ),
  BANK_ACCOUNT: svgBox(
    "#22c55e",
    `<path d="M16 26l16-9 16 9H16zM21 26v14M32 26v14M43 26v14M15 44h34" fill="none" stroke="#22c55e" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`
  ),
  SERVER: svgBox(
    "#8b5cf6",
    `<rect x="16" y="18" width="32" height="11" rx="3" fill="none" stroke="#8b5cf6" stroke-width="3"/><rect x="16" y="35" width="32" height="11" rx="3" fill="none" stroke="#8b5cf6" stroke-width="3"/><circle cx="23" cy="23.5" r="1.8" fill="#8b5cf6"/><circle cx="23" cy="40.5" r="1.8" fill="#8b5cf6"/>`
  ),
  DATABASE: svgBox(
    "#8b5cf6",
    `<ellipse cx="32" cy="21" rx="14" ry="5" fill="none" stroke="#8b5cf6" stroke-width="3"/><path d="M18 21v22c0 2.8 6.3 5 14 5s14-2.2 14-5V21M18 32c0 2.8 6.3 5 14 5s14-2.2 14-5" fill="none" stroke="#8b5cf6" stroke-width="3"/>`
  ),
  IDENTITY: svgBox(
    "#3b82f6",
    `<circle cx="32" cy="25" r="7" fill="none" stroke="#3b82f6" stroke-width="3.2"/><path d="M18 46c2-7 8-11 14-11s12 4 14 11" fill="none" stroke="#3b82f6" stroke-width="3.2" stroke-linecap="round"/>`
  )
}

export const UI_ICONS = {
  unlock: svgBox(
    "#0a84ff",
    `<rect x="18" y="29" width="28" height="19" rx="4" fill="none" stroke="#0a84ff" stroke-width="3.2"/><path d="M24 29v-5a8 8 0 0 1 15.2-3.5" fill="none" stroke="#0a84ff" stroke-width="3.2" stroke-linecap="round"/><circle cx="32" cy="38.5" r="2.5" fill="#0a84ff"/>`
  ),
  lock: svgBox(
    "#ef4444",
    `<rect x="18" y="29" width="28" height="19" rx="4" fill="none" stroke="#ef4444" stroke-width="3.2"/><path d="M24 29v-5a8 8 0 0 1 16 0v5" fill="none" stroke="#ef4444" stroke-width="3.2"/>`
  ),
  sync: svgBox(
    "#10b981",
    `<path d="M44 26a13 13 0 0 0-22.5-4.5M20 38a13 13 0 0 0 22.5 4.5" fill="none" stroke="#10b981" stroke-width="3.2" stroke-linecap="round"/><path d="M44 18v8h-8M20 46v-8h8" fill="none" stroke="#10b981" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`
  ),
  otp: svgBox(
    "#f59e0b",
    `<circle cx="32" cy="32" r="14" fill="none" stroke="#f59e0b" stroke-width="3.2"/><path d="M32 23v9l6 4" fill="none" stroke="#f59e0b" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`
  ),
  generator: svgBox(
    "#a855f7",
    `<path d="M32 16v6M32 42v6M16 32h6M42 32h6M21 21l4.2 4.2M38.8 38.8L43 43M43 21l-4.2 4.2M25.2 38.8L21 43" stroke="#a855f7" stroke-width="3.2" stroke-linecap="round"/><circle cx="32" cy="32" r="4.5" fill="#a855f7"/>`
  ),
  warning: svgBox(
    "#ef4444",
    `<path d="M32 17L48 45H16L32 17z" fill="none" stroke="#ef4444" stroke-width="3.2" stroke-linejoin="round"/><path d="M32 28v8" stroke="#ef4444" stroke-width="3.2" stroke-linecap="round"/><circle cx="32" cy="40.5" r="1.8" fill="#ef4444"/>`
  )
}

export function getCategoryIcon(category: string): WoxImage {
  const key = category.trim().toUpperCase().replace(/\s+/g, "_")
  return CATEGORY_ICONS[key] ?? APP_ICON
}
