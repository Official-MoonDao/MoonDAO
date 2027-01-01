import {
  ANNOUNCE_PROJECT_BUDGET,
  MAX_BUDGET_USD,
  NEXT_QUARTER_BUDGET_USD,
  PROJECT_SYSTEM_CONFIG,
} from 'const/config'
import { useRouter } from 'next/router'
import { useContext, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { pageTakesBanners, useBannerSlot } from '@/lib/layout/bannerSlot'
import { formatSubmissionWindowClose, getSubmissionWindowClose } from '@/lib/utils/dates'
import useNow from '@/lib/utils/hooks/useNow'
import SiteBanner from './SiteBanner'

// These already say when proposals close, or are the place to submit one.
const PROJECT_PAGES = [
  '/projects-overview',
  '/projects',
  '/proposals',
  '/proposal-template',
  '/submit',
]

// Close instant for this cycle (3:00 AM Pacific, including any grace day).
const SUBMISSION_DEADLINE = getSubmissionWindowClose()
const SUBMISSION_DEADLINE_LABEL = formatSubmissionWindowClose(SUBMISSION_DEADLINE).label

/** Tells Citizens that proposals are open. Only they can submit one, so nobody else sees it. */
export default function ProjectBanner() {
  const router = useRouter()
  const { citizen } = useContext(CitizenContext)
  const [isVisible, setIsVisible] = useState(true)
  const isOpen = useNow() < SUBMISSION_DEADLINE.getTime()
  const hasSlot = useBannerSlot(
    'project',
    ANNOUNCE_PROJECT_BUDGET &&
      isVisible &&
      isOpen &&
      !!citizen &&
      pageTakesBanners(router.pathname) &&
      !PROJECT_PAGES.includes(router.pathname) &&
      process.env.NEXT_PUBLIC_HIDE_PROJECT_BANNER !== 'true'
  )

  if (!hasSlot) return null

  const usd = (amount: number) => `$${amount.toLocaleString('en-US')}`

  return (
    <SiteBanner
      title="Project proposals are open."
      href={PROJECT_SYSTEM_CONFIG.submissionUrl}
      action="Submit"
      onClose={() => setIsVisible(false)}
      testId="project-banner"
      more={`Total budget: ${usd(NEXT_QUARTER_BUDGET_USD)}. Max per project: ${usd(
        MAX_BUDGET_USD
      )}.`}
    >
      {`Deadline: ${SUBMISSION_DEADLINE_LABEL}.`}
    </SiteBanner>
  )
}
