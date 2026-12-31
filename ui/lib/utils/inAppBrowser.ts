// Social apps open links in their own embedded browser. Apple Pay and Google
// Pay often fail there, and a wallet sign-in can be lost when the app closes,
// so the citizen checkout asks these visitors to continue in their real
// browser.

export type InAppBrowserApp =
  | 'instagram'
  | 'facebook'
  | 'threads'
  | 'tiktok'
  | 'linkedin'
  | 'snapchat'
  | 'x'

export type MobileOs = 'ios' | 'android' | 'other'

export type InAppBrowserInfo = {
  app: InAppBrowserApp
  os: MobileOs
}

// Order matters: Threads and Instagram user agents can also carry FB tokens.
const APP_PATTERNS: [InAppBrowserApp, RegExp][] = [
  ['instagram', /\bInstagram\b/i],
  ['threads', /\bBarcelona\b/],
  ['facebook', /FBAN|FBAV|FB_IAB|FBIOS|FB4A|\bMessenger\b/],
  ['tiktok', /musical_ly|BytedanceWebview|\bTikTok\b/i],
  ['linkedin', /LinkedInApp/i],
  ['snapchat', /Snapchat/i],
  ['x', /TwitterAndroid|Twitter for (iPhone|iPad)/i],
]

export const IN_APP_BROWSER_NAMES: Record<InAppBrowserApp, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  threads: 'Threads',
  tiktok: 'TikTok',
  linkedin: 'LinkedIn',
  snapchat: 'Snapchat',
  x: 'X',
}

export function mobileOsFromUserAgent(userAgent: string): MobileOs {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return 'ios'
  if (/Android/i.test(userAgent)) return 'android'
  return 'other'
}

export function detectInAppBrowser(userAgent: string | null | undefined): InAppBrowserInfo | null {
  if (!userAgent) return null
  for (const [app, pattern] of APP_PATTERNS) {
    if (pattern.test(userAgent)) {
      return { app, os: mobileOsFromUserAgent(userAgent) }
    }
  }
  return null
}

// A link that asks the phone to open `url` in its regular browser, or null
// when there is no such link for this OS. On Android an intent URL hands the
// page to Chrome. On iOS 17 and later the x-safari-https scheme opens Safari;
// some apps block it, so the notice always shows manual steps as well.
export function externalBrowserUrl(url: string, os: MobileOs): string | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:') return null
  // The fragment is not needed to resume the flow, and a '#' would end the
  // intent's path early.
  parsed.hash = ''
  const clean = parsed.toString()
  const rest = clean.slice('https://'.length)

  if (os === 'android') {
    return (
      `intent://${rest}#Intent;scheme=https;package=com.android.chrome;` +
      `S.browser_fallback_url=${encodeURIComponent(clean)};end`
    )
  }
  if (os === 'ios') {
    return `x-safari-https://${rest}`
  }
  return null
}

const LOGIN_METHODS = ['wallet', 'sms', 'email', 'google', 'twitter', 'discord', 'github'] as const

/** The ways to sign in that work here. Google refuses to run inside another app's browser. */
export function loginMethodsFor(userAgent?: string | null) {
  const inApp = detectInAppBrowser(userAgent)
  return LOGIN_METHODS.filter((method) => method !== 'google' || !inApp)
}

// How to leave the in-app browser by hand, for the visitor's app and OS.
export function openExternallySteps(info: InAppBrowserInfo): string {
  const browser = info.os === 'android' ? 'Chrome' : info.os === 'ios' ? 'Safari' : 'your browser'
  if (info.app === 'instagram' || info.app === 'threads' || info.app === 'facebook') {
    return `Tap the ••• menu in the top-right corner, then choose "Open in external browser" (or "Open in ${browser}").`
  }
  return `Open the share or ••• menu, then choose "Open in browser" (or "Open in ${browser}").`
}
