import { ArrowTopRightOnSquareIcon, LinkIcon } from '@heroicons/react/24/outline'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import {
  detectInAppBrowser,
  externalBrowserUrl,
  IN_APP_BROWSER_NAMES,
  InAppBrowserInfo,
  openExternallySteps,
} from '@/lib/utils/inAppBrowser'

export type InAppBrowserAction = 'open_link' | 'copy_link' | 'continue_here'

type InAppBrowserNoticeProps = {
  // Called once when the page is open inside a social app's browser.
  onDetected?: (info: InAppBrowserInfo) => void
  onAction?: (action: InAppBrowserAction, info: InAppBrowserInfo) => void
}

/**
 * Asks visitors who opened the checkout inside Instagram, Facebook or another
 * app's embedded browser to continue in Safari or Chrome. Apple Pay and Google
 * Pay often fail in those browsers, so card checkout cannot finish there.
 * Renders nothing in a regular browser.
 */
export default function InAppBrowserNotice({ onDetected, onAction }: InAppBrowserNoticeProps) {
  const [info, setInfo] = useState<InAppBrowserInfo | null>(null)
  const [pageUrl, setPageUrl] = useState('')
  const [collapsed, setCollapsed] = useState(false)

  // Detect after mount so server and client render the same markup.
  useEffect(() => {
    if (typeof navigator === 'undefined') return
    const detected = detectInAppBrowser(navigator.userAgent)
    if (!detected) return
    setInfo(detected)
    setPageUrl(window.location.href)
    onDetected?.(detected)
    // Detection runs once per page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!info) return null

  const appName = IN_APP_BROWSER_NAMES[info.app]
  const browserName =
    info.os === 'android' ? 'Chrome' : info.os === 'ios' ? 'Safari' : 'your browser'
  const openUrl = pageUrl ? externalBrowserUrl(pageUrl, info.os) : null

  async function copyLink() {
    onAction?.('copy_link', info as InAppBrowserInfo)
    try {
      await navigator.clipboard.writeText(pageUrl)
      toast.success(`Link copied. Paste it into ${browserName}.`)
    } catch {
      toast.error('Could not copy the link. Use the ••• menu instead.')
    }
  }

  if (collapsed) {
    return (
      <div
        className="mb-6 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-xs text-amber-100/90"
        role="status"
      >
        {`Payment may not work in ${appName}'s browser. `}
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="underline underline-offset-2 hover:text-white"
        >
          {`Open in ${browserName}`}
        </button>
      </div>
    )
  }

  return (
    <div
      className="mb-6 rounded-2xl border border-amber-400/30 bg-amber-400/[0.08] p-4 sm:p-5"
      role="alert"
      data-testid="in-app-browser-notice"
    >
      <h3 className="text-base font-semibold text-white">{`Open this page in ${browserName}`}</h3>
      <p className="mt-1 text-sm leading-relaxed text-slate-300">
        {`You're in ${appName}'s built-in browser, where Apple Pay and Google Pay often don't work. Switch to ${browserName} before you start so you can finish checkout.`}
      </p>
      <p className="mt-2 text-sm leading-relaxed text-slate-300">{openExternallySteps(info)}</p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        {openUrl && (
          <a
            href={openUrl}
            onClick={() => onAction?.('open_link', info)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100"
          >
            <ArrowTopRightOnSquareIcon width={18} height={18} />
            {`Open in ${browserName}`}
          </a>
        )}
        <button
          type="button"
          onClick={copyLink}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/5"
        >
          <LinkIcon width={18} height={18} />
          Copy link
        </button>
        <button
          type="button"
          onClick={() => {
            onAction?.('continue_here', info)
            setCollapsed(true)
          }}
          className="px-2 py-2.5 text-xs text-slate-400 underline underline-offset-2 hover:text-slate-200"
        >
          Continue here anyway
        </button>
      </div>
    </div>
  )
}
