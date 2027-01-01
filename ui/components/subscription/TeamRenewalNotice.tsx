import Link from 'next/link'
import {
  daysUntil,
  expiryPhrase,
  formatRenewalDate,
  renewalPath,
} from '@/lib/subscription/renewalPipeline'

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
      className={`mb-6 flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between ${
        expired ? 'border-red-400/50 bg-red-500/15' : 'border-amber-300/40 bg-amber-400/10'
      }`}
    >
      <div>
        <p className="font-heading text-lg font-semibold text-white">
          Your Team membership {expiryPhrase(daysLeft)}
        </p>
        <p className="mt-1 text-sm text-slate-200">
          {expired
            ? `It ended on ${formatRenewalDate(
                expiresAt
              )}. Extend it to bring your profile, jobs and listings back.`
            : `It runs through ${formatRenewalDate(
                expiresAt
              )}. Any wallet can pay, so your Safe’s signers don’t need to approve it.`}
        </p>
      </div>
      <Link
        href={renewalPath('team', tokenId)}
        className="shrink-0 rounded-full bg-white px-5 py-2.5 text-center text-sm font-semibold text-[#070b34] hover:bg-slate-200"
      >
        Review and extend
      </Link>
    </aside>
  )
}
