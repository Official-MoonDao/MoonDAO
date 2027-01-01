import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { buildBugReportHref, formatBugReportEnvironment } from '@/lib/github/bugReport'
import form from './Form.module.css'

type ReportBugButtonProps = {
  /** Replaces the button's look, for a plain link in a row of links. */
  className?: string
}

export default function ReportBugButton({ className = form.small }: ReportBugButtonProps) {
  const router = useRouter()
  const chain = process.env.NEXT_PUBLIC_CHAIN || 'unknown'
  const asPath = router.asPath || '/'

  const [href, setHref] = useState(() =>
    buildBugReportHref({
      pageUrl: asPath,
      environment: formatBugReportEnvironment({ chain }),
    })
  )

  useEffect(() => {
    setHref(
      buildBugReportHref({
        pageUrl: window.location.href,
        environment: formatBugReportEnvironment({
          chain,
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          userAgent: navigator.userAgent,
        }),
      })
    )
  }, [asPath, chain])

  return (
    <Link
      id="report-bug-button"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Report a bug on GitHub"
      className={className}
    >
      Report a bug
    </Link>
  )
}
