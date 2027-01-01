import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'

type DashboardSignInPromptProps = {
  onSignIn: () => void
  title?: string
  body?: string
}

/**
 * Shown on /dashboard when nobody is signed in. Reminder emails land here,
 * and a redirect to the homepage hides the next step.
 */
export default function DashboardSignInPrompt({
  onSignIn,
  title = 'Sign in to your dashboard',
  body = 'Use the same email, Google account or wallet you joined with, so your Citizenship shows up.',
}: DashboardSignInPromptProps) {
  return (
    <div data-testid="dashboard-sign-in-prompt">
      <DirectoryShell
        title={title}
        intro={body}
        artwork="/assets/home-print/city-dusk.webp"
        focus="50% 100%"
      >
        <button
          type="button"
          data-testid="dashboard-sign-in-button"
          onClick={onSignIn}
          className={home.button}
        >
          Sign in
        </button>
      </DirectoryShell>
    </div>
  )
}
