import Link from 'next/link'
import { useEffect, useState } from 'react'
import { readAnalyticsConsent } from '@/lib/analytics/attribution'
import { setAnalyticsConsent } from '@/lib/analytics/consent'
import { analyticsConsentGate } from '@/lib/analytics/ga4'
import {
  CONSENT_CHANGE_EVENT,
  readAdOptOut,
  readGlobalPrivacyControl,
  setAdOptOut,
} from '@/lib/analytics/metaPixel'
import DirectoryShell from '@/components/directory/DirectoryShell'
import Segmented from '@/components/directory/Segmented'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from '@/components/layout/PrivacyChoices.module.css'

type Choice = 'on' | 'off'
/** `analytics` is null when the visitor's country is not known and nothing was chosen. */
type Choices = { analytics: Choice | null; ads: Choice; gpc: boolean }

const OPTIONS: { value: Choice; label: string }[] = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
]

/** What applies now, or undefined while the country's default is still on its way. */
function readAnalytics(): Choice | null | undefined {
  const stored = readAnalyticsConsent()
  if (stored !== null) return stored ? 'on' : 'off'
  // Nothing stored: a browser that blocks storage, or a visitor who never chose.
  const gate = analyticsConsentGate()
  if (gate === 'unknown') return undefined
  if (gate === 'passthrough') return null
  return gate === 'granted' ? 'on' : 'off'
}

function readChoices(): Choices | null {
  const analytics = readAnalytics()
  if (analytics === undefined) return null
  const gpc = readGlobalPrivacyControl()
  // The Meta Pixel only ever loads with analytics on, so the page must not say otherwise.
  const ads = readAnalyticsConsent() === true && !gpc && !readAdOptOut()
  return { analytics, ads: ads ? 'on' : 'off', gpc }
}

/**
 * Turns analytics and ad measurement on or off in this browser. This is also the
 * "Do Not Sell or Share My Personal Information" page. A Global Privacy Control
 * signal is honored without any action here.
 */
export default function PrivacyChoices() {
  const [choices, setChoices] = useState<Choices | null>(null)
  const [status, setStatus] = useState('')

  useEffect(() => {
    const refresh = () => setChoices((shown) => readChoices() ?? shown)
    refresh()
    // On a first visit the country's default can arrive after this page renders.
    window.addEventListener(CONSENT_CHANGE_EVENT, refresh)
    return () => window.removeEventListener(CONSENT_CHANGE_EVENT, refresh)
  }, [])

  const chooseAnalytics = (value: Choice) => {
    // Turning analytics on is not a yes to ad measurement: that stays a choice of its own.
    if (value === 'on' && choices?.analytics !== 'on') setAdOptOut(true)
    setAnalyticsConsent(value === 'on')
    const saved = readAnalyticsConsent() === (value === 'on')
    setStatus(
      `Analytics is ${value}. ${
        saved
          ? 'Saved in this browser.'
          : 'This browser blocks saving, so it applies until you close or reload the site.'
      }`
    )
  }

  const chooseAds = (value: Choice) => {
    setAdOptOut(value === 'off')
    setStatus(`Sharing for advertising is ${value}. Saved in this browser.`)
  }

  return (
    <>
      <Head
        title="Your Privacy Choices"
        description="Turn analytics and ad measurement on or off, and opt out of the sale or sharing of your personal information."
      />
      <DirectoryShell
        title="Your privacy choices"
        intro="Choose what this site may measure, or tell us not to sell or share your personal information."
        artwork="/assets/home-print/foil-lines.webp"
      >
        <div className={styles.rows}>
          <section className={styles.row}>
            <div>
              <h2 className={home.title}>Analytics</h2>
              <p className={styles.text}>
                Google Analytics uses cookies to count visits and show us which pages and campaigns
                work.
              </p>
              {choices?.analytics === null && (
                <p className={styles.text}>
                  We could not tell which country you are in, so the default for your region applies
                  until you choose.
                </p>
              )}
            </div>
            <div className={styles.control}>
              {choices && (
                <Segmented
                  label="Analytics"
                  options={OPTIONS}
                  value={choices.analytics}
                  onChange={chooseAnalytics}
                />
              )}
            </div>
          </section>

          <section className={styles.row}>
            <div>
              <h2 className={home.title}>Sharing for advertising</h2>
              <p className={styles.text}>
                On our membership pages, the Meta Pixel shows us which of our Facebook and Instagram
                ads work. We do not sell personal information for money, but some US state laws,
                including California&apos;s, call this &ldquo;sharing&rdquo;. Choose Off to opt out.
              </p>
            </div>
            <div className={styles.control}>
              {choices?.gpc ? (
                <p className={styles.fixed}>
                  Off. Your browser sends a Global Privacy Control signal.
                </p>
              ) : choices && choices.analytics !== 'on' ? (
                <p className={styles.fixed}>
                  {choices.analytics === 'off' ? 'Off, because analytics is off.' : 'Off.'}
                </p>
              ) : choices ? (
                <Segmented
                  label="Sharing for advertising"
                  options={OPTIONS}
                  value={choices.ads}
                  onChange={chooseAds}
                />
              ) : null}
            </div>
          </section>

          <section className={styles.row}>
            <div>
              <h2 className={home.title}>What stays on</h2>
              <p className={styles.text}>
                Signing in, connecting a wallet and password-protected pages need cookies or browser
                storage to work. Vercel Analytics counts page views without cookies. With analytics
                off, Google still counts page views and actions, but without cookies.
              </p>
            </div>
          </section>
        </div>

        <p className={styles.saved} role="status">
          {status}
        </p>

        <div className={styles.notes}>
          <p className={styles.text}>
            On another browser or device, or after clearing your site data, choose again there. A{' '}
            <a href="https://globalprivacycontrol.org/" target="_blank" rel="noopener noreferrer">
              Global Privacy Control
            </a>{' '}
            signal always counts as opting out of sharing.
          </p>
          <p className={styles.text}>
            Questions? Email <a href="mailto:info@moondao.com">info@moondao.com</a> or read the{' '}
            <Link href="/privacy-policy">Privacy Policy</Link>.
          </p>
        </div>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}
