import Link from 'next/link'
import {
  daysUntil,
  expiryPhrase,
  formatRenewalDate,
  renewalPath,
} from '@/lib/subscription/renewalPipeline'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './RenewPage.module.css'

const NOTICE_DAYS = 60

type TeamRenewalNoticeProps = {
  tokenId: string
  expiresAt: number
  nowSec?: number
}

/** Tells a Team's managers that the membership is ending, starting 60 days out. */
export default function TeamRenewalNotice({
  tokenId,
  expiresAt,
  nowSec = Math.floor(Date.now() / 1000),
}: TeamRenewalNoticeProps) {
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) return null
  const daysLeft = daysUntil(expiresAt, nowSec)
  if (daysLeft > NOTICE_DAYS) return null
  const expired = daysLeft <= 0

  return (
    <aside
      data-testid="team-renewal-notice"
      data-tone={expired ? 'bad' : 'warn'}
      className={`${form.notice} ${styles.notice}`}
    >
      <div>
        <p>
          <strong>Your Team membership {expiryPhrase(daysLeft)}</strong>
        </p>
        <p>
          {expired
            ? `It ended on ${formatRenewalDate(
                expiresAt
              )}. Extend it to bring your profile, jobs and listings back.`
            : `It runs through ${formatRenewalDate(
                expiresAt
              )}. Any wallet can pay, so your Safe’s signers don’t need to approve it.`}
        </p>
      </div>
      <Link href={renewalPath('team', tokenId)} className={home.button}>
        Review and extend
      </Link>
    </aside>
  )
}
