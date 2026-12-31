import Image from 'next/image'
import Link from 'next/link'
import { ReactNode } from 'react'
import home from '@/components/home/citizen/CitizenHome.module.css'
import flow from './Flow.module.css'

type OnboardingShellProps = {
  children: ReactNode
  /** Shown top right, for example "Signed in as …". */
  account?: ReactNode
  onClose?: () => void
}

/** One step in the middle of the screen, and nothing else to click. */
export default function OnboardingShell({ children, account, onClose }: OnboardingShellProps) {
  return (
    <div data-testid="onboarding-shell" className={`${home.root} ${home.print} ${flow.page}`}>
      <div className={flow.sky} aria-hidden />
      <header className={flow.top}>
        <Link href="/" aria-label="MoonDAO home" className={flow.home}>
          <Image src="/Original_White.png" alt="" width={114} height={32} priority />
        </Link>
        <div className={flow.account}>
          {account}
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close" className={flow.close}>
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
                <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2.4" />
              </svg>
            </button>
          )}
        </div>
      </header>
      <div className={flow.column}>{children}</div>
    </div>
  )
}
