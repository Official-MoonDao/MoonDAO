import { useContext } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useActiveAccount, useLogin } from '@/lib/wallet/hooks'
import { XP_VERIFIERS } from '@/lib/xp/config'
import CitizenLookup from '@/components/dashboard/CitizenLookup'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import CitizenExpiredPanel from '@/components/subscription/CitizenExpiredPanel'
import Quests from '@/components/xp/Quests'
import styles from '@/components/xp/Quests.module.css'

const HEADER = { title: 'Quests', artwork: '/assets/home-print/runway-lights.webp' }

function QuestsContent() {
  const { citizen, expiredCitizen, isLoading, lookupFailed } = useContext(CitizenContext)
  const { ready, authenticated } = usePrivyAccount()
  const { login } = useLogin()
  const account = useActiveAccount()

  if (citizen && account?.address) {
    return (
      <DirectoryShell
        {...HEADER}
        intro="Do things that help MoonDAO, then claim MOONEY for each one you finish."
      >
        <Quests />
      </DirectoryShell>
    )
  }
  if (expiredCitizen) {
    return (
      <div className={`${home.root} ${styles.expired}`}>
        <CitizenExpiredPanel feature="Quests" />
      </div>
    )
  }
  if (authenticated && lookupFailed && !isLoading) return <CitizenLookup {...HEADER} />
  const checking = !ready || (authenticated && (citizen || isLoading))
  return (
    <DirectoryShell
      {...HEADER}
      intro="Citizens earn MOONEY for things that help MoonDAO, like voting, joining a team and contributing code."
    >
      {checking ? (
        <p role="status" className={styles.gateHeight}>
          Checking your Citizenship…
        </p>
      ) : (
        <div className={styles.gateHeight}>
          <div className={styles.gate}>
            <CitizenButton href="/citizen">Become a Citizen</CitizenButton>
            {!authenticated && (
              <button type="button" onClick={() => login()} className={home.ghost}>
                Sign in
              </button>
            )}
          </div>
          <p className="mt-6 max-w-[46ch]">
            {authenticated
              ? "This account isn't a Citizen yet. If you joined with another email or wallet, sign in with that one."
              : 'Already a Citizen? Sign in to see your quests.'}
          </p>
        </div>
      )}
      <ul className={`${styles.list} ${styles.preview}`} aria-label="Quests">
        {XP_VERIFIERS.map(({ verifierId, title, description }) => (
          <li key={verifierId} className={styles.quest}>
            <h2 className={styles.name}>{title}</h2>
            <p>{description}</p>
          </li>
        ))}
      </ul>
    </DirectoryShell>
  )
}

export default function QuestsPage() {
  return (
    <section id="quests-container">
      <Head
        title="Quests"
        description="Do things that help MoonDAO, like voting, joining a team and contributing code, and claim MOONEY for them."
        image="https://ipfs.io/ipfs/QmXY1axN4tQGV7CQBFtoE4hMZM3TRGMqqg5DD5LG3dz1dA"
      />
      <QuestsContent />
      <NoticeFooter isFullwidth />
    </section>
  )
}
