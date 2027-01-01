import confetti from 'canvas-confetti'
import VotesTableABI from 'const/abis/Votes.json'
import {
  DEFAULT_CHAIN_V5,
  TABLELAND_ENDPOINT,
  VOTES_TABLE_ADDRESSES,
  VOTES_TABLE_NAMES,
} from 'const/config'
import fs from 'fs'
import { GetStaticPaths, GetStaticProps } from 'next'
import Link from 'next/link'
import { useRouter } from 'next/router'
import path from 'path'
import { ReactNode, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendTransaction, waitForReceipt } from 'thirdweb'
import {
  ballotChoices,
  Election,
  electionPhase,
  ElectionPhase,
  getElection,
  listBuildableElections,
} from '@/lib/elections/elections'
import {
  emptyElectionResults,
  ElectionResults,
  ElectionVoter,
  fetchElectionResults,
  sealElectionResults,
} from '@/lib/elections/fetchElectionResults'
import { parseRankedBallot } from '@/lib/elections/rankedChoice'
import { formatVoteDate, useVoteTimeZone } from '@/lib/elections/voteDates'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { formatNumberUSStyle } from '@/lib/nance'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useTotalVMOONEY } from '@/lib/tokens/hooks/useTotalVMOONEY'
import { useActiveAccount } from '@/lib/wallet/hooks'
import DirectoryShell from '@/components/directory/DirectoryShell'
import RankedBallot, { BallotChoice } from '@/components/elections/RankedBallot'
import RankedChoiceExplainer from '@/components/elections/RankedChoiceExplainer'
import RankedChoiceResults from '@/components/elections/RankedChoiceResults'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import Votes from '@/components/layout/Votes'
import { PrivyWeb3Button } from '@/components/privy/PrivyWeb3Button'
import YouTubeEmbed from '@/components/townhall/YouTubeEmbed'
import styles from '@/components/vote/Vote.module.css'
import VoterRow from '@/components/vote/VoterRow'

type ElectionData = {
  slug: string
  results: ElectionResults
  // Whether `results` is the committed final snapshot.
  isFinal: boolean
  // False while ballots are sealed server-side.
  revealed: boolean
  // True when the ballots could not be read, so an empty result is not "no votes".
  failed: boolean
}

type ElectionPageProps = ElectionData & {
  companion: ElectionData | null
  // When this page was built, so the first paint is the same on the server and in the browser.
  builtAt: number
}

type ElectionParts = { status: ReactNode; ballot: ReactNode; voters: ReactNode }

function closeTimeVisible(election: Election, phase: ElectionPhase) {
  return !election.hideCloseTime || phase === 'counting' || phase === 'closed'
}

function timeUntil(iso: string | null, now: number) {
  if (!iso) return null
  const minutes = Math.round((Date.parse(iso) - now) / 60_000)
  if (minutes <= 0) return null
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'}`
  const days = Math.round(hours / 24)
  return days <= 60 ? `${days} days` : null
}

const PHASE_LABEL: Record<ElectionPhase, string> = {
  unscheduled: 'Dates to be announced',
  upcoming: 'Opening soon',
  open: 'Voting is open',
  counting: 'Voting has closed',
  closed: 'Final results',
}

function ElectionVote({
  election,
  results,
  isFinal,
  revealed,
  failed,
  now,
  isCompanion = false,
  children,
}: Omit<ElectionData, 'slug'> & {
  election: Election
  now: number
  // Its title is a heading of its own on the page, so what is inside goes one level down.
  isCompanion?: boolean
  children: (parts: ElectionParts) => ReactNode
}) {
  const router = useRouter()
  const chain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(chain)
  const account = useActiveAccount()
  const userAddress = account?.address

  const timeZone = useVoteTimeZone()

  const phase = electionPhase(election, now)
  const votingOver = phase === 'counting' || phase === 'closed'
  const resultsRevealed = revealed && (phase === 'counting' || phase === 'closed')

  const candidates = election.candidates
  const choices = useMemo(() => ballotChoices(election), [election])
  const choiceKeys = useMemo(() => choices.map((c) => c.key), [choices])
  const ballotItems: BallotChoice[] = useMemo(
    () =>
      choices.map((c) => {
        const candidate = candidates.find((x) => x.id === c.key)
        return candidate
          ? {
              ...c,
              handle: candidate.handle,
              bio: candidate.bio,
              platformUrl: candidate.platformUrl,
            }
          : c
      }),
    [choices, candidates]
  )

  // Ballots are weighted by vMOONEY at close, so show that rather than today's.
  // A hidden close time may be a placeholder, so show today's until it's set.
  const closeTimestamp =
    phase === 'open' && election.closesAt && !election.hideCloseTime
      ? Math.floor(Date.parse(election.closesAt) / 1000)
      : undefined
  const { totalVMOONEY, isLoading: vpLoading } = useTotalVMOONEY(
    userAddress,
    undefined,
    closeTimestamp
  )
  const { totalVMOONEY: currentVMOONEY } = useTotalVMOONEY(userAddress)
  const votingPower = Math.sqrt(totalVMOONEY) || 0
  const lockEndsBeforeClose = !vpLoading && votingPower <= 0 && currentVMOONEY > 0

  const votesContract = useContract({
    address: VOTES_TABLE_ADDRESSES[chainSlug],
    chain,
    abi: VotesTableABI.abi as any,
  })
  const votesTableName = VOTES_TABLE_NAMES[chainSlug]

  const [ranking, setRanking] = useState<number[]>([])
  const [savedBallot, setSavedBallot] = useState<number[] | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitStage, setSubmitStage] = useState<'wallet' | 'recording' | null>(null)
  const [justVoted, setJustVoted] = useState(false)

  const lookupExisting = async (address: string) => {
    const stmt = `SELECT * FROM ${votesTableName} WHERE voteId = ${
      election.voteId
    } AND address = '${address.toLowerCase()}'`
    const res = await fetch(`${TABLELAND_ENDPOINT}?statement=${encodeURIComponent(stmt)}`)
    if (!res.ok) throw new Error(`Tableland lookup failed (${res.status})`)
    const data = await res.json()
    return Array.isArray(data) && data.length > 0 ? data[0] : null
  }

  useEffect(() => {
    if (!userAddress || !votesTableName) {
      setSavedBallot(null)
      return
    }
    lookupExisting(userAddress)
      .then((row) => {
        if (!row) {
          setSavedBallot(null)
          return
        }
        const ballot = parseRankedBallot(row.vote, choiceKeys)
        setSavedBallot(ballot)
        setRanking(ballot)
      })
      .catch(() => setSavedBallot(null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userAddress, votesTableName, choiceKeys])

  const labelFor = (key: number) => choices.find((c) => c.key === key)?.label ?? `Choice ${key}`

  const handleSubmit = async () => {
    if (!account || !userAddress) return
    if (electionPhase(election) !== 'open') {
      toast.error('Voting is not open.', { style: toastStyle })
      return
    }
    if (ranking.length === 0) {
      toast.error('Rank at least one choice.', { style: toastStyle })
      return
    }
    if (votingPower <= 0) {
      toast.error('You need vMOONEY to vote in this election.', { style: toastStyle })
      return
    }
    if (!votesContract) {
      toast.error('The vote is still loading. Try again in a moment.', {
        style: toastStyle,
      })
      return
    }

    setIsSubmitting(true)
    let sent = false
    try {
      // Re-check right before submitting: inserting twice violates
      // unique(address, voteId), and updating a missing row silently no-ops.
      let exists = savedBallot !== null
      try {
        exists = Boolean(await lookupExisting(userAddress))
      } catch (lookupErr) {
        console.warn('[election] pre-submit lookup failed; using cached value', lookupErr)
      }
      const tx = prepareContractCall({
        contract: votesContract,
        method: (exists ? 'updateTableCol' : 'insertIntoTable') as string,
        params: [BigInt(election.voteId), JSON.stringify(ranking)],
      })
      setSubmitStage('wallet')
      const { transactionHash } = await sendTransaction({ transaction: tx, account })
      sent = true
      setSubmitStage('recording')
      await waitForReceipt({ client, chain, transactionHash })
      const submitted = [...ranking]
      setSavedBallot(submitted)
      setJustVoted(true)
      confetti({
        disableForReducedMotion: true,
        particleCount: 150,
        spread: 100,
        origin: { y: 0.6 },
        shapes: ['circle', 'star'],
        colors: ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2'],
      })
      toast.success(exists ? 'Ballot updated.' : 'Ballot recorded.', { style: toastStyle })
      refreshAfterVote(userAddress, submitted)
    } catch (error: any) {
      console.error('[election] submit failed:', error)
      const raw: string = error?.shortMessage || error?.cause?.shortMessage || error?.message || ''
      const lower = raw.toLowerCase()
      let message = 'Your ballot was not sent. Please try again.'
      if (sent) {
        message =
          'Your ballot was sent, but we could not confirm it. Wait a minute, then refresh this page to check.'
      } else if (lower.includes('user rejected') || lower.includes('user denied')) {
        message = 'You cancelled this in your wallet. Your ballot was not sent.'
      } else if (lower.includes('insufficient funds')) {
        message = `You need a little ETH on ${chain.name ?? 'Arbitrum'} to pay the network fee.`
      }
      toast.error(message, { style: toastStyle, duration: 8000 })
    } finally {
      setIsSubmitting(false)
      setSubmitStage(null)
    }
  }

  // The tx confirms before Tableland indexes it, and the page is ISR-cached,
  // so wait for the row to show up, then regenerate and reload the props.
  const refreshAfterVote = async (address: string, submitted: number[]) => {
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
    const expected = JSON.stringify(submitted)
    for (let i = 0; i < 20; i++) {
      try {
        const row = await lookupExisting(address)
        if (row && JSON.stringify(parseRankedBallot(row.vote, choiceKeys)) === expected) break
      } catch {}
      await sleep(2000)
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await fetch('/api/elections/revalidate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: election.slug }),
      }).catch(() => null)
      if (res?.status !== 429) break
      await sleep(6000)
    }
    router.replace(router.asPath, undefined, { scroll: false })
  }

  const ballotChanged =
    savedBallot === null ||
    savedBallot.length !== ranking.length ||
    savedBallot.some((k, i) => k !== ranking[i])

  const voters = useMemo(() => {
    const me = userAddress?.toLowerCase()
    if (!justVoted || !me || results.voters.some((v) => v.address === me)) return results.voters
    return [...results.voters, { address: me, votingPower, ballot: [] }].sort(
      (a, b) => b.votingPower - a.votingPower
    )
  }, [results.voters, justVoted, userAddress, votingPower])
  const voterTotalVP = voters.reduce((sum, v) => sum + v.votingPower, 0)

  const opensLabel = formatVoteDate(election.opensAt, timeZone)
  const closesLabel = closeTimeVisible(election, phase)
    ? formatVoteDate(election.closesAt, timeZone)
    : null
  const countdown =
    phase === 'upcoming'
      ? timeUntil(election.opensAt, now)
      : closesLabel
      ? timeUntil(election.closesAt, now)
      : null
  const when =
    phase === 'upcoming' && opensLabel
      ? `Opens ${opensLabel}`
      : phase === 'open'
      ? closesLabel
        ? `Closes ${closesLabel}`
        : 'Closing date to be announced'
      : votingOver && closesLabel
      ? `Closed ${closesLabel}`
      : null

  const label =
    votingOver && (failed || !revealed)
      ? PHASE_LABEL.counting
      : votingOver && !isFinal
      ? 'First count'
      : PHASE_LABEL[phase]

  const Heading = isCompanion ? 'h3' : 'h2'

  return (
    <>
      {children({
        status: (
          <div className={styles.status}>
            <p>
              <b>{label}</b>
              {when && `. ${when}${countdown ? `, in ${countdown}` : ''}.`}
            </p>
            {!failed && phase !== 'unscheduled' && phase !== 'upcoming' && (
              <p>
                {voters.length === 0
                  ? votingOver
                    ? 'No one voted.'
                    : 'No one has voted yet.'
                  : `${voters.length === 1 ? '1 person' : `${voters.length} people`} ${
                      votingOver ? '' : 'have '
                    }voted.`}
              </p>
            )}
          </div>
        ),
        ballot:
          votingOver && (failed || !revealed) ? (
            <div role="status">
              <Heading className={home.title}>
                {failed ? 'The results didn’t load' : 'Voting has closed'}
              </Heading>
              <p className={styles.lead}>
                {failed
                  ? 'Refresh the page to try again.'
                  : 'The first count will show here soon. Refresh the page in a minute.'}
              </p>
            </div>
          ) : resultsRevealed ? (
            <div>
              <RankedChoiceResults
                outcome={results.tally}
                voterCount={results.totalVoters}
                isFinal={isFinal}
                heading={Heading}
                wonText={election.candidates.length === 1 ? 'was confirmed' : 'was elected'}
              />
              {!isFinal && (
                <p className={styles.notice}>
                  This is a first count. It can change until the final count is saved.
                </p>
              )}
              {savedBallot && savedBallot.length > 0 && (
                <p className={styles.text}>
                  You ranked {savedBallot.map((key, i) => `${i + 1}. ${labelFor(key)}`).join(', ')}.
                </p>
              )}
            </div>
          ) : (
            <div>
              <Heading className={home.title}>
                {phase === 'open' ? 'Cast your ballot' : 'Candidates'}
              </Heading>
              <p className={styles.lead}>
                {phase === 'open'
                  ? 'Rank as many choices as you like, starting with your favorite. If your top choice is knocked out, your vote moves to your next one.'
                  : phase === 'upcoming'
                  ? `You can rank these candidates once voting opens${
                      opensLabel ? ` on ${opensLabel}` : ''
                    }.`
                  : 'The dates of the vote will be announced.'}
              </p>

              {candidates.length === 0 ? (
                <p className={styles.notice}>The candidates will be announced.</p>
              ) : (
                <RankedBallot
                  choices={ballotItems}
                  value={ranking}
                  onChange={setRanking}
                  disabled={phase !== 'open'}
                />
              )}

              {phase === 'open' && candidates.length > 0 && (
                <div className={styles.cast}>
                  <div>
                    <p className={styles.label}>
                      {election.hideCloseTime
                        ? 'Your voting power now'
                        : 'Your voting power when voting closes'}
                    </p>
                    <p className={styles.power}>
                      {userAddress
                        ? vpLoading
                          ? 'Loading'
                          : formatNumberUSStyle(votingPower, true)
                        : 'Sign in to see it'}
                    </p>
                    {userAddress && lockEndsBeforeClose ? (
                      <p className={styles.warn}>
                        Your lock ends before voting closes, so your ballot would not count.{' '}
                        <Link href="/lock" className={styles.inline}>
                          Extend your lock
                        </Link>
                      </p>
                    ) : userAddress && !vpLoading && votingPower <= 0 ? (
                      <p className={styles.warn}>
                        You need vMOONEY to vote.{' '}
                        <Link href="/lock" className={styles.inline}>
                          Lock MOONEY
                        </Link>
                      </p>
                    ) : savedBallot ? (
                      <p className={styles.good}>
                        Your ballot is recorded. You can change it until voting closes.
                      </p>
                    ) : null}
                  </div>
                  <PrivyWeb3Button
                    label={
                      isSubmitting
                        ? 'Sending your ballot'
                        : savedBallot
                        ? ballotChanged
                          ? 'Update ballot'
                          : 'Ballot recorded'
                        : ranking.length === 0
                        ? 'Rank a choice to vote'
                        : 'Submit ballot'
                    }
                    signInLabel="Sign in to vote"
                    loadingLabel={
                      submitStage === 'wallet'
                        ? 'Confirm in your wallet'
                        : submitStage === 'recording'
                        ? 'Recording your ballot'
                        : 'Getting ready'
                    }
                    action={handleSubmit}
                    requiredChain={chain}
                    actionDisabled={
                      isSubmitting || ranking.length === 0 || votingPower <= 0 || !ballotChanged
                    }
                    className={styles.wide}
                  />
                </div>
              )}
            </div>
          ),
        voters: failed ? (
          !votingOver && (
            <div role="status">
              <Heading className={styles.sub}>Voters</Heading>
              <p className={styles.text}>
                The list of voters didn’t load. Refresh the page to try again.
              </p>
            </div>
          )
        ) : phase === 'unscheduled' || phase === 'upcoming' ? null : (
          <div>
            <Heading className={styles.sub}>Voters</Heading>
            {voters.length > 0 && (
              <p className={styles.text}>
                {resultsRevealed ? '' : 'Choices stay hidden until voting closes. '}
                The number is each voter’s voting power, {formatNumberUSStyle(
                  voterTotalVP,
                  true
                )}{' '}
                in total.
              </p>
            )}
            <Votes
              emptyStateMessage={votingOver ? 'No one voted.' : 'No one has voted yet.'}
              voteItems={voters.map((voter: ElectionVoter) => (
                <VoterRow
                  key={voter.address}
                  voter={voter}
                  choice={
                    resultsRevealed &&
                    voter.ballot.length > 0 &&
                    `First choice: ${labelFor(voter.ballot[0])}`
                  }
                  power={formatNumberUSStyle(voter.votingPower, true)}
                />
              ))}
            />
          </div>
        ),
      })}
    </>
  )
}

export default function ElectionPage({
  slug,
  results,
  isFinal,
  revealed,
  failed,
  companion,
  builtAt,
}: ElectionPageProps) {
  const election = useMemo(() => getElection(slug) as Election, [slug])
  const companionElection = useMemo(
    () => (companion ? getElection(companion.slug) : null),
    [companion]
  )

  const [now, setNow] = useState(builtAt)
  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  const timeZone = useVoteTimeZone()
  const phase = electionPhase(election, now)
  const votingOver = phase === 'counting' || phase === 'closed'
  const opensLabel = formatVoteDate(election.opensAt, timeZone)
  const closesLabel = closeTimeVisible(election, phase)
    ? formatVoteDate(election.closesAt, timeZone)
    : null

  return (
    <>
      <Head title={election.title} description={election.summary} />
      <ElectionVote
        election={election}
        results={results}
        isFinal={isFinal}
        revealed={revealed}
        failed={failed}
        now={now}
      >
        {({ status, ballot, voters }) => (
          <DirectoryShell
            title={election.title}
            longTitle
            intro={`Ranked-choice vote for ${election.seat}, weighted by √vMOONEY.`}
            details={status}
            artwork="/assets/home-print/control-land.webp"
          >
            <div className={styles.layout}>
              <div className={styles.stack}>
                {ballot}
                {election.videoId && !votingOver && (
                  <div>
                    <h2 className={styles.sub}>How to vote</h2>
                    <div className={styles.video}>
                      <YouTubeEmbed videoId={election.videoId} title="How to vote" />
                    </div>
                  </div>
                )}
              </div>
              {voters}
            </div>

            {companion && companionElection && (
              <ElectionVote
                election={companionElection}
                results={companion.results}
                isFinal={companion.isFinal}
                revealed={companion.revealed}
                failed={companion.failed}
                now={now}
                isCompanion
              >
                {({ status, ballot, voters }) => (
                  <section id={companionElection.slug} className={styles.section}>
                    <h2 className={home.title}>{companionElection.title}</h2>
                    <p className={styles.text}>
                      {companionElection.summary}{' '}
                      {votingOver
                        ? 'This was a separate ballot from the one above.'
                        : 'This is a separate ballot from the one above. Vote on both.'}
                    </p>
                    {status}
                    <div className={`${styles.layout} ${styles.inSection}`}>
                      {ballot}
                      {voters}
                    </div>
                  </section>
                )}
              </ElectionVote>
            )}

            <section className={styles.section}>
              <h2 className={home.title}>How this election {votingOver ? 'worked' : 'works'}</h2>
              <p className={styles.text}>{election.summary}</p>
              <ol className={styles.steps}>
                <li>
                  Voters rank the candidates in order of preference. They don’t have to rank
                  everyone.
                </li>
                <li>
                  Each vote is weighted by the square root of the voter’s vMOONEY at the moment
                  voting closes.
                </li>
                <li>
                  If no one has more than half the votes, the last-place choice is knocked out and
                  those ballots move to each voter’s next choice. This repeats until someone wins.
                </li>
                <li>
                  Nothing is counted until voting closes. Ballots stay hidden until then, and voters
                  can change theirs.
                </li>
              </ol>
              <RankedChoiceExplainer />
              <dl className={styles.facts}>
                <div>
                  <dt>{votingOver ? 'Voting opened' : 'Voting opens'}</dt>
                  <dd>{opensLabel ?? 'To be announced'}</dd>
                </div>
                <div>
                  <dt>{votingOver ? 'Voting closed' : 'Voting closes'}</dt>
                  <dd>{closesLabel ?? 'To be announced'}</dd>
                </div>
              </dl>
              {election.links && election.links.length > 0 && (
                <ul className={styles.links}>
                  {election.links.map((link) => (
                    <li key={link.url}>
                      <a
                        href={link.url}
                        {...(link.url.startsWith('/')
                          ? {}
                          : { target: '_blank', rel: 'noopener noreferrer' })}
                        className={home.link}
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </DirectoryShell>
        )}
      </ElectionVote>
      <NoticeFooter isFullwidth />
    </>
  )
}

export const getStaticPaths: GetStaticPaths = async () => ({
  paths: listBuildableElections().map((e) => ({ params: { slug: e.slug } })),
  fallback: false,
})

async function loadElectionData(election: Election): Promise<ElectionData> {
  const slug = election.slug
  if (election.closed) {
    const snapshotPath = path.join(process.cwd(), 'lib/elections/snapshots', `${slug}.json`)
    if (fs.existsSync(snapshotPath)) {
      const results = JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) as ElectionResults
      return { slug, results, isFinal: true, revealed: true, failed: false }
    }
  }

  let results: ElectionResults
  let failed = false
  try {
    results = await fetchElectionResults(election)
  } catch (error) {
    console.error(`[election] failed to load results for ${slug}:`, error)
    results = emptyElectionResults(election)
    failed = true
  }
  const phase = electionPhase(election)
  const revealed = phase === 'counting' || phase === 'closed'
  if (!revealed) results = sealElectionResults(election, results)
  return { slug, results, isFinal: false, revealed, failed }
}

export const getStaticProps: GetStaticProps<ElectionPageProps> = async ({ params }) => {
  const slug = String(params?.slug ?? '')
  const buildable = listBuildableElections()
  const election = getElection(slug)
  if (!election || !buildable.includes(election)) return { notFound: true }

  const companionElection = election.companionSlug ? getElection(election.companionSlug) : null
  const [data, companion] = await Promise.all([
    loadElectionData(election),
    companionElection && buildable.includes(companionElection)
      ? loadElectionData(companionElection)
      : Promise.resolve(null),
  ])
  const allFinal = data.isFinal && (!companion || companion.isFinal)
  return {
    props: { ...data, companion, builtAt: Date.now() },
    revalidate: allFinal ? false : 60,
  }
}
