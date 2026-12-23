import ReferralShare from '@/components/referral/ReferralShare'
import useReferralOverview from '@/components/referral/useReferralOverview'

/** Invite prompt at the end of the welcome screen. */
export default function WelcomeReferral({ citizenId, name }: { citizenId: string; name: string }) {
  const { reward } = useReferralOverview()
  return (
    <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-left">
      <p className="font-heading font-semibold text-white">
        Give a free month. Get {reward ?? 'paid'}.
      </p>
      <p className="mb-3 mt-1 text-sm text-slate-300">
        Give your friend a free month of MoonDAO. If they become a paying member, we send you{' '}
        {reward ?? 'a reward'}.
      </p>
      <ReferralShare citizenId={citizenId} name={name} />
    </div>
  )
}
