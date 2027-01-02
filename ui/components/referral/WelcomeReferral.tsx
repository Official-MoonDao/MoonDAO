import { inviteOffer } from '@/lib/citizen/inviteOffer'
import flow from '@/components/onboarding/flow/Flow.module.css'
import ReferralShare from '@/components/referral/ReferralShare'
import useReferralOverview from '@/components/referral/useReferralOverview'

/** Invite prompt at the end of the welcome screen. */
export default function WelcomeReferral({ citizenId, name }: { citizenId: string; name: string }) {
  const { reward } = useReferralOverview()
  return (
    <section className={flow.extra}>
      <h2>{inviteOffer().shareTitle(reward)}</h2>
      <p className={`${flow.text} pb-4 pt-1.5`}>{inviteOffer().shareIntro(reward)}</p>
      <ReferralShare citizenId={citizenId} name={name} />
    </section>
  )
}
