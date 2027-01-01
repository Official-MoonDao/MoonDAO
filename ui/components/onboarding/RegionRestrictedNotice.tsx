import { useRouter } from 'next/router'
import home from '@/components/home/citizen/CitizenHome.module.css'
import FlowButton from './flow/FlowButton'
import FlowHeading from './flow/FlowHeading'
import OnboardingShell from './flow/OnboardingShell'
import flow from './flow/Flow.module.css'

type RegionRestrictedNoticeProps = {
  // Tailors the copy to the flow the visitor tried to enter.
  type?: 'citizen' | 'team'
}

/**
 * Shown to EU/EEA visitors who land on a flow that would permanently store
 * personal data on chain. GDPR prevents us from offering that in these regions,
 * but visitors can still explore the rest of the Space Acceleration Network.
 */
export default function RegionRestrictedNotice({ type = 'citizen' }: RegionRestrictedNoticeProps) {
  const router = useRouter()

  return (
    <OnboardingShell onClose={() => void router.push('/')}>
      <div data-testid="region-restricted-notice" className={flow.step}>
        <FlowHeading title="Not available where you are yet">
          Becoming a {type} writes your details to a public blockchain, where they can never be
          deleted. EU, EEA, and UK privacy law (GDPR) does not allow that, so we cannot sign you up
          yet.
        </FlowHeading>
        <p className={flow.text}>
          You can still meet the citizens and teams, and follow what we are building.
        </p>
        <div className={`${flow.tight} pt-6`}>
          <FlowButton onClick={() => void router.push('/network')}>Explore the network</FlowButton>
          <a
            href="https://moondao.com/discord"
            target="_blank"
            rel="noopener noreferrer"
            className={`${home.ghost} ${flow.fill}`}
          >
            Get updates on Discord
          </a>
        </div>
      </div>
    </OnboardingShell>
  )
}
