import { useRouter } from 'next/router'
import FlowButton from './flow/FlowButton'
import OnboardingShell from './flow/OnboardingShell'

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
      <div data-testid="region-restricted-notice" className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">
          Not available where you are yet
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-slate-300">
          Becoming a {type} writes your details to a public blockchain, where they can never be
          deleted. EU, EEA, and UK privacy law (GDPR) does not allow that, so we cannot sign you up
          yet.
        </p>
        <p className="mt-3 text-[15px] leading-relaxed text-slate-400">
          You can still meet the citizens and teams, and follow what we are building.
        </p>
        <div className="mt-7 space-y-3">
          <FlowButton onClick={() => void router.push('/network')}>Explore the network</FlowButton>
          <a
            href="https://moondao.com/discord"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-[15px] font-medium text-white transition-colors hover:border-white/30 hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            Get updates on Discord
          </a>
        </div>
      </div>
    </OnboardingShell>
  )
}
