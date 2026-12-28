import Link from 'next/link'
import { useEffect, useState } from 'react'
import { readAnalyticsConsent } from '@/lib/analytics/attribution'
import { setAnalyticsConsent } from '@/lib/analytics/consent'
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
type Choices = { analytics: Choice; ads: Choice; gpc: boolean }

const OPTIONS: { value: Choice; label: string }[] = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
]

function readChoices(): Choices {
  const analytics = readAnalyticsConsent() === true
  const gpc = readGlobalPrivacyControl()
  // The Meta Pixel only ever loads with analytics on, so the page must not say otherwise.
  const ads = analytics && !gpc && !readAdOptOut()
  return { analytics: analytics ? 'on' : 'off', ads: ads ? 'on' : 'off', gpc }
}

/**
 * Turns analytics and ad measurement on or off in this browser. This is also the
 * "Do Not Sell or Share My Personal Information" page. A Global Privacy Control
 * signal is honored without any action here.
 */
export default function PrivacyChoices() {
  const [choices, setChoices] = useState<Choices | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const refresh = () => setChoices(readChoices())
    refresh()
    // On a first visit the country's default can arrive after this page renders.
    window.addEventListener(CONSENT_CHANGE_EVENT, refresh)
    return () => window.removeEventListener(CONSENT_CHANGE_EVENT, refresh)
  }, [])

  const chooseAnalytics = (value: Choice) => {
    // Turning analytics on is not a yes to ad measurement: that stays a choice of its own.
    if (value === 'on' && choices?.analytics === 'off') setAdOptOut(true)
    setAnalyticsConsent(value === 'on')
    setSaved(true)
  }

  const chooseAds = (value: Choice) => {
    setAdOptOut(value === 'off')
    setSaved(true)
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
              ) : choices?.analytics === 'off' ? (
                <p className={styles.fixed}>Off, because analytics is off.</p>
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
                storage to work. Vercel Analytics counts page views without cookies.
              </p>
            </div>
          </section>
        </div>

        <p className={styles.saved} role="status">
          {saved ? 'Saved in this browser.' : ''}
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
