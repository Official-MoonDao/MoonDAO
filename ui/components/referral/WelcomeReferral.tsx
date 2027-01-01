import flow from '@/components/onboarding/flow/Flow.module.css'
import ReferralShare from '@/components/referral/ReferralShare'
import useReferralOverview from '@/components/referral/useReferralOverview'

/** Invite prompt at the end of the welcome screen. */
export default function WelcomeReferral({ citizenId, name }: { citizenId: string; name: string }) {
  const { reward } = useReferralOverview()
  return (
    <section className={flow.extra}>
      <h2>Give a free month. Get {reward ?? 'paid'}.</h2>
      <p className={`${flow.text} pb-4 pt-1.5`}>
        Give your friend a free month of MoonDAO. If they become a paying member, we send you{' '}
        {reward ?? 'a reward'}.
      </p>
      <ReferralShare citizenId={citizenId} name={name} />
    </section>
  )
}
