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
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import styles from './InAppBrowserNotice.module.css'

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
      <div className={`${form.notice} ${styles.notice}`} data-tone="warn" role="status">
        <p>{`Payment may not work in ${appName}'s browser.`}</p>
        <button type="button" onClick={() => setCollapsed(false)} className={form.quiet}>
          {`Open in ${browserName}`}
        </button>
      </div>
    )
  }

  return (
    <div
      className={`${form.notice} ${styles.notice}`}
      data-tone="warn"
      role="alert"
      data-testid="in-app-browser-notice"
    >
      <p>
        <strong>{`Open this page in ${browserName}`}</strong>
      </p>
      <p>
        {`You're in ${appName}'s built-in browser, where Apple Pay and Google Pay often don't work. Switch to ${browserName} before you start so you can finish checkout.`}
      </p>
      <p>{openExternallySteps(info)}</p>
      <div className={styles.actions}>
        {openUrl && (
          <a href={openUrl} onClick={() => onAction?.('open_link', info)} className={home.button}>
            <ArrowTopRightOnSquareIcon width={18} height={18} aria-hidden />
            {`Open in ${browserName}`}
          </a>
        )}
        <button type="button" onClick={copyLink} className={home.ghost}>
          <LinkIcon width={18} height={18} aria-hidden />
          Copy link
        </button>
        <button
          type="button"
          onClick={() => {
            onAction?.('continue_here', info)
            setCollapsed(true)
          }}
          className={form.quiet}
        >
          Continue here anyway
        </button>
      </div>
    </div>
  )
}
