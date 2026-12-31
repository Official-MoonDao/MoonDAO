import {
  DEFAULT_CHAIN_V5,
  DISTRIBUTION_TABLE_NAMES,
  PROJECT_TABLE_NAMES,
  PROPOSALS_TABLE_NAMES,
} from 'const/config'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useMemo } from 'react'
import { getProjectDisplayName } from '@/lib/project/getProjectDisplayName'
import { projectTitle } from '@/lib/project/projectListing'
import { useProjectTitles } from '@/lib/project/useProjectTitles'
import { quarterLabel, readQuarter } from '@/lib/project/voteAudits'
import { getRetroCohort } from '@/lib/projectCycle/cycleQuarters'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { useActiveAccount } from '@/lib/wallet/hooks'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import { PrivyWeb3Button } from '@/components/privy/PrivyWeb3Button'
import styles from '@/components/project/ProjectVote.module.css'

type Allocation = { id: string; name: string; MDP: number | string | null; percent: number }

const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)
const DISTRIBUTION_TABLE_NAME = DISTRIBUTION_TABLE_NAMES[chainSlug]
const PROPOSALS_TABLE_NAME = PROPOSALS_TABLE_NAMES[chainSlug]
const PROJECT_TABLE_NAME = PROJECT_TABLE_NAMES[chainSlug]

/** A new vote takes a moment to reach the table, so keep looking. */
const LOOK_AGAIN = 10_000

function parseDistribution(raw: unknown): Record<string, number> {
  if (typeof raw !== 'string') return (raw as Record<string, number>) || {}
  try {
    return JSON.parse(raw) || {}
  } catch {
    return {}
  }
}

/** Where a vote on projects ends: what was voted, and the way back to change it. */
export default function ProjectVoteThankYou() {
  const router = useRouter()
  const address = useActiveAccount()?.address
  const cycle = readQuarter(router.isReady ? router.query : {}, getRetroCohort())
  const { quarter, year } = cycle

  // The two votes live in different Tableland tables.
  const rawType = Array.isArray(router.query.type) ? router.query.type[0] : router.query.type
  const isMemberVote = rawType === 'member'
  const table = isMemberVote ? PROPOSALS_TABLE_NAME : DISTRIBUTION_TABLE_NAME

  const {
    data: votes,
    isLoading: voteLoading,
    error,
  } = useTablelandQuery(
    router.isReady && address && table
      ? `SELECT * FROM ${table} WHERE year = ${year} AND quarter = ${quarter} AND address = '${address.toLowerCase()}' LIMIT 1`
      : null,
    { revalidateOnFocus: false, refreshInterval: LOOK_AGAIN }
  )

  const vote = useMemo(() => {
    const row =
      address && Array.isArray(votes)
        ? votes.find((v: any) => v?.address?.toLowerCase() === address.toLowerCase())
        : undefined
    return Object.entries(parseDistribution(row?.distribution))
      .map(([id, percent]) => ({ id, percent: Number(percent) || 0 }))
      .filter(({ id, percent }) => percent > 0 && /^\d+$/.test(id))
  }, [votes, address])

  // By id and not by quarter: rewards can go to projects from earlier quarters.
  const { data: projects, isLoading: projectsLoading } = useTablelandQuery(
    PROJECT_TABLE_NAME && vote.length > 0
      ? `SELECT id, name, MDP FROM ${PROJECT_TABLE_NAME} WHERE id IN (${vote
          .map(({ id }) => id)
          .join(',')})`
      : null,
    { revalidateOnFocus: false }
  )

  const allocations: Allocation[] = useMemo(() => {
    const byId = new Map<string, any>(
      Array.isArray(projects) ? projects.map((p: any) => [String(p.id), p]) : []
    )
    return vote
      .map(({ id, percent }) => {
        const project = byId.get(id)
        return {
          id,
          percent,
          MDP: project?.MDP ?? null,
          name: project ? getProjectDisplayName(project) : `Project ${id}`,
        }
      })
      .sort((a, b) => b.percent - a.percent)
  }, [vote, projects])
  const titles = useProjectTitles(allocations)

  const loading = !router.isReady || (Boolean(address) && (voteLoading || projectsLoading))
  const found = !loading && allocations.length > 0
  const voteName = `${quarterLabel(cycle)} ${isMemberVote ? 'proposals' : 'rewards'}`
  const back = `/projects?tab=${isMemberVote ? 'proposals' : 'retroactive'}`

  return (
    <section id="thank-you-container">
      <Head title="Your vote" description="What you voted for, and how to change it." />
      <DirectoryShell
        title={found ? 'Thanks for voting' : 'Your vote'}
        intro={found ? `Your vote on the ${voteName} is in.` : `How you voted on the ${voteName}.`}
        artwork="/assets/home-print/rainbow-dusk.webp"
        focus="50% 55%"
      >
        {loading ? (
          <p className={styles.loading} role="status">
            Looking up your vote…
          </p>
        ) : found ? (
          <>
            <h2 className={home.title}>How you shared it out</h2>
            <ul className={`${styles.ranked} ${styles.mine}`}>
              {allocations.map(({ id, name, MDP, percent }) => (
                <li key={id}>
                  <div className={styles.result}>
                    <span className={styles.name}>
                      {MDP != null && MDP !== '' ? (
                        <Link href={`/project/${MDP}`}>{projectTitle(titles[id] ?? name)}</Link>
                      ) : (
                        projectTitle(titles[id] ?? name)
                      )}
                    </span>
                    <span className={styles.share}>{percent}%</span>
                    <span className={styles.bar} aria-hidden>
                      <span style={{ width: `${Math.min(percent, 100)}%` }} />
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            <p className={styles.after}>
              You can change your vote until voting closes. The new one replaces this one, and can
              take a minute to show up here.
            </p>
            <div className={home.actions}>
              <CitizenButton href={back}>Change my vote</CitizenButton>
              <CitizenButton href="/projects?tab=active" variant="ghost">
                Active projects
              </CitizenButton>
            </div>
          </>
        ) : (
          <div className={styles.lookup}>
            <h2 className={home.title} role="status">
              {!address
                ? 'Sign in to see your vote'
                : error
                ? "Your vote didn't load"
                : "Your vote isn't here yet"}
            </h2>
            <p>
              {!address
                ? 'Use the wallet you voted with.'
                : error
                ? 'That says nothing about the vote itself. This page keeps trying.'
                : 'A new vote can take a minute to show up, and this page keeps looking. If you voted with another wallet, sign in with that one.'}
            </p>
            <div className={home.actions}>
              {!address && (
                <PrivyWeb3Button
                  action={() => {}}
                  skipNetworkCheck
                  noGradient
                  noPadding
                  className={`${home.button} ${styles.submit}`}
                  label="Sign in"
                />
              )}
              <CitizenButton href={back} variant={address ? 'primary' : 'ghost'}>
                Back to the vote
              </CitizenButton>
            </div>
          </div>
        )}
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </section>
  )
}
