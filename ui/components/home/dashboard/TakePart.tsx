import { ANNOUNCE_PROJECT_BUDGET, NEXT_QUARTER_BUDGET_USD } from 'const/config'
import Link from 'next/link'
import type { NextStepKey } from '@/lib/dashboard/nextStep'
import type { DashboardProps } from '@/lib/dashboard/types'
import type { QuestProgress } from '@/lib/xp/useQuestProgress'
import { Arrow } from '@/components/home/citizen/CitizenButton'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import d from './Dashboard.module.css'

type Row = { key: string; href: string; name: string; detail: string; ready?: boolean }

type TakePartProps = {
  /** Already at the top of the page, so it is left out here. */
  leading: NextStepKey
  pitchDeadline: string | null
  voting: boolean
  canVote: boolean
  proposals: DashboardProps['proposals']
  quests: QuestProgress | null
  inviteReward: string | null
}

/** What a citizen can act on now. A row with nothing to do is not shown. */
export default function TakePart({
  leading,
  pitchDeadline,
  voting,
  canVote,
  proposals,
  quests,
  inviteReward,
}: TakePartProps) {
  const rows: Row[] = []

  if (voting && proposals.open > 0) {
    rows.push(
      canVote
        ? {
            key: 'vote',
            href: '/projects',
            name: 'Vote on proposals',
            detail: `${proposals.open} open now`,
          }
        : {
            key: 'vote',
            href: '/lock',
            name: 'Get a vote',
            detail: 'Voting is open. Lock MOONEY to take part.',
          }
    )
  } else if (proposals.inReview > 0) {
    rows.push({
      key: 'review',
      href: '/projects',
      name: 'Read the new proposals',
      detail: `${proposals.inReview} with the Senate now`,
    })
  }

  if (pitchDeadline) {
    const budget = ANNOUNCE_PROJECT_BUDGET
      ? `$${NEXT_QUARTER_BUDGET_USD.toLocaleString('en-US')} set aside. `
      : ''
    rows.push({
      key: 'pitch',
      href: '/proposals',
      name: 'Get a project funded',
      detail: `${budget}Pitch by ${pitchDeadline}.`,
    })
  }

  rows.push({
    key: 'contribute',
    href: '/contributions',
    name: 'Get rewarded for your work',
    detail: 'Share what you did for space this quarter.',
  })

  const claimable = quests?.claimable ?? 0
  // Loading and unknown read the same as "still to do"; only a finished list drops the row.
  if (!quests || quests.next) {
    rows.push({
      key: 'quests',
      href: '/quests',
      name: 'Earn XP',
      detail:
        claimable > 0
          ? `${claimable} ${claimable === 1 ? 'quest' : 'quests'} ready to claim`
          : 'Complete quests to level up.',
      ready: claimable > 0,
    })
  }

  rows.push({
    key: 'invite',
    href: '/invite',
    name: 'Invite a friend',
    detail: `They get a free month. You get ${inviteReward ?? 'paid'} if they stay.`,
  })

  return (
    <section data-cta-location="dashboard-take-part">
      <h2 className={styles.title}>Ways to take part</h2>
      <ul className={d.rows}>
        {rows
          .filter((row) => row.key !== leading)
          .map(({ key, href, name, detail, ready }) => (
            <li key={key}>
              <Link href={href} className={d.row} data-testid={`take-part-${key}`}>
                <span className={d.rowName}>{name}</span>
                <span className={ready ? d.rowReady : d.rowDetail}>{detail}</span>
                <Arrow className={d.rowArrow} />
              </Link>
            </li>
          ))}
      </ul>
    </section>
  )
}
