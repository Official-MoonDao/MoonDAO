import { XMarkIcon } from '@heroicons/react/24/outline'
import Image from 'next/image'
import Link from 'next/link'
import { ReactNode } from 'react'

type OnboardingShellProps = {
  children: ReactNode
  /** Sits under the card, in small print. */
  footer?: ReactNode
  /** Shown top right, for example "Signed in as …". */
  account?: ReactNode
  onClose?: () => void
}

/** One card in the middle of the screen, and nothing else to click. */
export default function OnboardingShell({
  children,
  footer,
  account,
  onClose,
}: OnboardingShellProps) {
  return (
    <div
      data-testid="onboarding-shell"
      className="relative flex min-h-[100dvh] w-full flex-col bg-black text-white"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_45%_at_50%_0%,rgba(66,94,235,0.20),transparent_70%)]"
      />
      <header className="relative z-10 flex h-16 items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          aria-label="MoonDAO home"
          className="rounded-lg p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
        >
          <Image src="/Original_White.png" alt="" width={107} height={30} priority />
        </Link>
        <div className="flex min-w-0 items-center gap-1">
          {account}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
            >
              <XMarkIcon className="h-6 w-6" />
            </button>
          )}
        </div>
      </header>
      <div className="relative z-10 flex flex-1 flex-col items-center px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[clamp(0.5rem,6vh,5rem)]">
        <div className="w-full max-w-[420px]">{children}</div>
        {footer && (
          <div className="mt-6 w-full max-w-[420px] text-center text-xs leading-relaxed text-slate-500">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}
