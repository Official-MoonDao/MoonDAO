import FlowButton from './flow/FlowButton'
import flow from './flow/Flow.module.css'

type TeamWelcomeProps = {
  hasLogo: boolean
  /** The team page can be opened without a "not found". */
  metadataReady: boolean
  metadataTimedOut: boolean
  onGoToTeamPage: () => void
  onGoToNetwork: () => void
}

/** The last step: the team exists, and there is one place to go. */
export default function TeamWelcome({
  hasLogo,
  metadataReady,
  metadataTimedOut,
  onGoToTeamPage,
  onGoToNetwork,
}: TeamWelcomeProps) {
  const pageIsLate = metadataTimedOut && !metadataReady

  return (
    <div data-testid="team-welcome" className={flow.tight}>
      {(pageIsLate || !hasLogo) && (
        <p className={flow.text}>
          {pageIsLate
            ? 'Your team page is taking longer than usual. It will show up in the network soon.'
            : 'You can add your logo on your team page.'}
        </p>
      )}
      <FlowButton
        id="team-welcome-continue-button"
        pending={!metadataReady && !metadataTimedOut}
        pendingLabel="Preparing your team page"
        onClick={pageIsLate ? onGoToNetwork : onGoToTeamPage}
      >
        {pageIsLate ? 'Explore the network' : 'Go to your team page'}
      </FlowButton>
      {!pageIsLate && (
        <FlowButton variant="quiet" onClick={onGoToNetwork} className="justify-self-center">
          Explore the network
        </FlowButton>
      )}
    </div>
  )
}
