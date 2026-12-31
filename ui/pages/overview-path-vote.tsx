import confetti from 'canvas-confetti'
import VotesTableABI from 'const/abis/Votes.json'
import {
  OVERVIEW_PATH_VOTE_CLOSED,
  OVERVIEW_PATH_VOTE_DEADLINE,
  OVERVIEW_PATH_VOTE_ID,
  OVERVIEW_TOKEN_ADDRESS,
  TABLELAND_ENDPOINT,
  VOTES_TABLE_ADDRESSES,
  VOTES_TABLE_NAMES,
} from 'const/config'
import { useRouter } from 'next/router'
import { Fragment, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { emptyPathVoteResults, fetchPathVoteResults } from '@/lib/overview-path-vote/fetchResults'
import type { PathVoteResults, PathVoteVoter } from '@/lib/overview-path-vote/fetchResults'
import {
  getPathVoteOption,
  isPathVoteOptionId,
  PATH_VOTE_AT_A_GLANCE,
  PATH_VOTE_DILIGENCE_AXES,
  PATH_VOTE_FINDINGS,
  PATH_VOTE_OPTIONS,
} from '@/lib/overview-path-vote/options'
import type { PathVoteOption, PathVoteOptionId } from '@/lib/overview-path-vote/options'
import { getPathVoteSnapshot, hasPathVoteSnapshot } from '@/lib/overview-path-vote/snapshot'
import { arbitrum } from '@/lib/rpc/chains'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import useWatchTokenBalance from '@/lib/tokens/hooks/useWatchTokenBalance'
import { useActiveAccount } from '@/lib/wallet/hooks'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import Votes from '@/components/layout/Votes'
import { PrivyWeb3Button } from '@/components/privy/PrivyWeb3Button'
import YouTubeEmbed from '@/components/townhall/YouTubeEmbed'
import More from '@/components/vote/More'
import ResultBars from '@/components/vote/ResultBars'
import styles from '@/components/vote/Vote.module.css'
import VoterRow from '@/components/vote/VoterRow'

type OverviewPathVoteProps = {
  voteResults: PathVoteResults
  tokenAddress: string
  /** ISO timestamp when results were frozen (from snapshot), if applicable. */
  voteClosedAt?: string | null
  /** The votes could not be read, so an empty result is not "no votes". */
  failed?: boolean
}

const whole = (amount: number) => amount.toLocaleString('en-US', { maximumFractionDigits: 0 })

// Dates are in UTC, so the server and every reader see the same day.
const longDate = (date: Date) =>
  date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })

function optionName(option: PathVoteOption) {
  return option.id === 'abstain' ? option.title : `Option ${option.letter}: ${option.title}`
}

export default function OverviewPathVote({
  voteResults,
  tokenAddress,
  voteClosedAt = null,
  failed = false,
}: OverviewPathVoteProps) {
  const router = useRouter()
  const overviewChain = arbitrum
  const overviewChainSlug = getChainSlug(overviewChain)
  const account = useActiveAccount()
  const userAddress = account?.address

  const userBalance = useWatchTokenBalance(overviewChain, tokenAddress)

  const [selectedOption, setSelectedOption] = useState<PathVoteOptionId | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [hasExistingVote, setHasExistingVote] = useState(false)
  const [previousVote, setPreviousVote] = useState<{
    optionId: PathVoteOptionId
    amount: number
  } | null>(null)
  const [displayResults, setDisplayResults] = useState(voteResults)
  const [isRefreshing, setIsRefreshing] = useState(false)

  useEffect(() => {
    setDisplayResults(voteResults)
  }, [voteResults])

  const deadline = OVERVIEW_PATH_VOTE_DEADLINE ? new Date(OVERVIEW_PATH_VOTE_DEADLINE) : null
  // Closed either by the explicit flag (a hard close, independent of the clock)
  // or by the optional deadline elapsing. The flag path serves a frozen
  // snapshot; the deadline path falls back to the live tally.
  const deadlinePassed = deadline != null && Date.now() > deadline.getTime()
  const votingClosed = OVERVIEW_PATH_VOTE_CLOSED || deadlinePassed
  // Per-option tallies stay sealed until voting closes, mirroring the
  // governance proposal pages. Until then we only show who has voted and with
  // how much voting power.
  const resultsRevealed = votingClosed

  const votesContract = useContract({
    address: VOTES_TABLE_ADDRESSES[overviewChainSlug],
    chain: overviewChain,
    abi: VotesTableABI.abi as any,
  })

  const votesTableName = VOTES_TABLE_NAMES[overviewChainSlug]

  // Load the connected wallet's existing vote (if any) so we can show it and
  // route the submit to updateTableCol instead of insertIntoTable.
  useEffect(() => {
    if (!userAddress || !votesTableName) {
      setHasExistingVote(false)
      setPreviousVote(null)
      return
    }
    const checkExisting = async () => {
      try {
        const stmt = `SELECT * FROM ${votesTableName} WHERE voteId = ${OVERVIEW_PATH_VOTE_ID} AND address = '${userAddress.toLowerCase()}'`
        const res = await fetch(`${TABLELAND_ENDPOINT}?statement=${encodeURIComponent(stmt)}`)
        if (res.ok) {
          const data = await res.json()
          if (Array.isArray(data) && data.length > 0) {
            setHasExistingVote(true)
            try {
              const vote =
                typeof data[0].vote === 'string' ? JSON.parse(data[0].vote) : data[0].vote
              const entries = Object.entries(vote)
              if (entries.length > 0) {
                const [optionId, amount] = entries[0]
                if (isPathVoteOptionId(optionId)) {
                  setPreviousVote({
                    optionId,
                    amount: Number(amount) || 0,
                  })
                  setSelectedOption(optionId)
                }
              }
            } catch {}
          } else {
            setHasExistingVote(false)
            setPreviousVote(null)
          }
        }
      } catch {
        setHasExistingVote(false)
      }
    }
    checkExisting()
  }, [userAddress, votesTableName])

  // Overlay the connected user's live balance onto the displayed tallies, so
  // the totals don't look stale relative to the balance shown right above
  // them (ISR revalidates every 60s; the balance hook is live).
  const visibleResults = useMemo(() => {
    // Once the vote is closed the displayed tally is the frozen snapshot, so we
    // never overlay the connected wallet's live balance onto it.
    if (votingClosed) return displayResults
    if (!previousVote || userBalance == null || !Number.isFinite(userBalance) || userBalance <= 0) {
      return displayResults
    }
    const liveAmount = Math.floor(userBalance)
    const entry = displayResults.results.find((r) => r.optionId === previousVote.optionId)
    if (!entry || previousVote.amount === liveAmount) return displayResults
    if (entry.totalVoted >= liveAmount) return displayResults

    const userServerContribution = Math.min(entry.totalVoted, previousVote.amount)
    const adjustedResults = displayResults.results.map((r) =>
      r.optionId === previousVote.optionId
        ? {
            ...r,
            totalVoted: Math.max(0, r.totalVoted - userServerContribution + liveAmount),
          }
        : r
    )
    const totalVoted = adjustedResults.reduce((s, r) => s + r.totalVoted, 0)
    return {
      ...displayResults,
      results: adjustedResults.map((r) => ({
        ...r,
        percentage: totalVoted > 0 ? Math.round((r.totalVoted / totalVoted) * 1000) / 10 : 0,
      })),
      totalVoted: Math.round(totalVoted * 100) / 100,
    }
  }, [displayResults, previousVote, userBalance, votingClosed])

  const handleSubmit = async () => {
    if (!account) return
    if (deadline != null && Date.now() > deadline.getTime()) {
      toast.error('Voting has closed.', { style: toastStyle })
      return
    }
    if (!selectedOption) {
      toast.error('Choose an option first.', { style: toastStyle })
      return
    }
    if (userBalance == null || !Number.isFinite(userBalance) || userBalance <= 0) {
      toast.error(
        userBalance == null || !Number.isFinite(userBalance)
          ? 'Your $OVERVIEW balance is still loading. Try again in a moment.'
          : 'You need $OVERVIEW to vote.',
        { style: toastStyle }
      )
      return
    }
    if (!votesContract) {
      toast.error('The vote is still loading. Try again in a moment.', {
        style: toastStyle,
      })
      return
    }

    const voteAmount = Math.floor(userBalance)
    if (!Number.isFinite(voteAmount) || voteAmount <= 0) {
      toast.error('You need at least 1 $OVERVIEW to vote.', {
        style: toastStyle,
      })
      return
    }

    setIsSubmitting(true)
    const vote = JSON.stringify({ [selectedOption]: voteAmount })

    try {
      // Re-check existence right before submitting: the mount-time check can
      // be stale (vote landed in another tab, wallet hop). Picking the wrong
      // method fails server-side — insert violates the unique(address,voteId)
      // constraint, update on a missing row silently no-ops.
      let existsNow = hasExistingVote
      try {
        const stmt = `SELECT id FROM ${votesTableName} WHERE voteId = ${OVERVIEW_PATH_VOTE_ID} AND address = '${userAddress!.toLowerCase()}'`
        const res = await fetch(`${TABLELAND_ENDPOINT}?statement=${encodeURIComponent(stmt)}`)
        if (res.ok) {
          const data = await res.json()
          existsNow = Array.isArray(data) && data.length > 0
        }
      } catch (lookupErr) {
        console.warn(
          '[overview-path-vote] pre-submit existence check failed; falling back to cached value',
          lookupErr
        )
      }

      const method = existsNow ? 'updateTableCol' : 'insertIntoTable'
      const tx = prepareContractCall({
        contract: votesContract,
        method: method as string,
        params: [OVERVIEW_PATH_VOTE_ID, vote],
      })
      await sendAndConfirmTransaction({ transaction: tx, account })
      setHasExistingVote(true)

      confetti({
        disableForReducedMotion: true,
        particleCount: 150,
        spread: 100,
        origin: { y: 0.6 },
        shapes: ['circle', 'star'],
        colors: ['#ffffff', '#FFD700', '#00FFFF', '#ff69b4', '#8A2BE2'],
      })
      const chosen = getPathVoteOption(selectedOption)
      toast.success(
        chosen?.id === 'abstain'
          ? 'Your vote to abstain is recorded.'
          : `Your vote for option ${chosen?.letter} is recorded.`,
        { style: toastStyle }
      )

      // Optimistic tally update: move the user's weight from their previous
      // option (if any) onto the newly selected one.
      setDisplayResults((current) => {
        const adjusted = current.results.map((r) => {
          let totalVoted = r.totalVoted
          let voterCount = r.voterCount
          if (previousVote && r.optionId === previousVote.optionId) {
            totalVoted = Math.max(0, totalVoted - previousVote.amount)
            if (previousVote.optionId !== selectedOption) {
              voterCount = Math.max(0, voterCount - 1)
            }
          }
          if (r.optionId === selectedOption) {
            totalVoted += voteAmount
            if (!previousVote || previousVote.optionId !== selectedOption) {
              voterCount += 1
            }
          }
          return { ...r, totalVoted, voterCount }
        })
        const totalVoted = adjusted.reduce((s, r) => s + r.totalVoted, 0)
        const totalVoters = adjusted.reduce((s, r) => s + r.voterCount, 0)
        // Optimistically reflect the connected wallet in the voter list with
        // its live weight (no choice attached, matching the sealed display).
        const lowerAddr = userAddress?.toLowerCase()
        const existing = lowerAddr
          ? current.voters.find((v) => v.address.toLowerCase() === lowerAddr)
          : undefined
        const nextVoters: PathVoteVoter[] = lowerAddr
          ? [
              {
                address: lowerAddr,
                votingPower: voteAmount,
                optionId: selectedOption,
                citizenName: existing?.citizenName,
                citizenId: existing?.citizenId,
              },
              ...current.voters.filter((v) => v.address.toLowerCase() !== lowerAddr),
            ].sort((a, b) => b.votingPower - a.votingPower)
          : current.voters
        return {
          results: adjusted.map((r) => ({
            ...r,
            percentage: totalVoted > 0 ? Math.round((r.totalVoted / totalVoted) * 1000) / 10 : 0,
          })),
          totalVoted: Math.round(totalVoted * 100) / 100,
          totalVoters: lowerAddr && !existing ? nextVoters.length : totalVoters,
          voters: nextVoters,
          winningOptionId: current.winningOptionId,
        }
      })

      setPreviousVote({ optionId: selectedOption, amount: voteAmount })

      // Poll for real data in the background, mirroring overview-vote.tsx.
      setIsRefreshing(true)
      const pollForUpdate = async (retries = 5) => {
        for (let i = 0; i < retries; i++) {
          await new Promise((r) => setTimeout(r, 4000 + i * 2000))
          try {
            await fetch('/api/revalidate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                secret: process.env.NEXT_PUBLIC_REVALIDATE_SECRET,
                path: '/overview-path-vote',
              }),
            })
            const res = await fetch('/overview-path-vote', {
              headers: { Accept: 'text/html' },
            })
            if (res.ok) {
              router.replace(router.asPath)
              break
            }
          } catch {}
        }
        setIsRefreshing(false)
      }
      pollForUpdate()
    } catch (error: any) {
      console.error('Error submitting vote:', error)
      const rawMessage: string =
        error?.shortMessage ||
        error?.cause?.shortMessage ||
        error?.cause?.message ||
        error?.message ||
        ''
      const lower = rawMessage.toLowerCase()

      let toastMessage = 'We could not record your vote. Please try again.'
      if (
        lower.includes('user rejected') ||
        lower.includes('user denied') ||
        lower.includes('rejected the request') ||
        lower.includes('action_rejected')
      ) {
        toastMessage = 'You cancelled this in your wallet. Your vote was not sent.'
      } else if (lower.includes('insufficient funds') || lower.includes('insufficient balance')) {
        toastMessage =
          'You need a little ETH on Arbitrum to pay the network fee. Add some to your wallet and try again.'
      } else if (
        lower.includes('chain') &&
        (lower.includes('mismatch') || lower.includes('switch'))
      ) {
        toastMessage = 'Your wallet is on another network. Switch it to Arbitrum and try again.'
      } else if (
        lower.includes('invalid bignumber') ||
        lower.includes('value="nan"') ||
        lower.includes("value='nan'")
      ) {
        toastMessage =
          'Your wallet sent something we could not read. Refresh the page and try again.'
      }

      toast.error(toastMessage, { style: toastStyle, duration: 8000 })
    } finally {
      setIsSubmitting(false)
    }
  }

  const previousOption = previousVote ? getPathVoteOption(previousVote.optionId) : null

  const closedDate =
    (deadlinePassed && deadline) || (voteClosedAt && new Date(voteClosedAt)) || null
  const votersLabel =
    visibleResults.totalVoters === 1 ? '1 person' : `${visibleResults.totalVoters} people`

  const winningOption = visibleResults.winningOptionId
    ? getPathVoteOption(visibleResults.winningOptionId)
    : null

  const optionDetails = (option: PathVoteOption) =>
    option.fundsImpact && (
      <More title="Funds, risk and best case">
        <dl className={styles.facts}>
          <div>
            <dt>Funds</dt>
            <dd>{option.fundsImpact}</dd>
          </div>
          <div>
            <dt>Candidate seat</dt>
            <dd>{option.candidateImpact}</dd>
          </div>
          <div>
            <dt>Real risk</dt>
            <dd>{option.realRisk}</dd>
          </div>
          <div>
            <dt>Best case</dt>
            <dd>{option.bestCase}</dd>
          </div>
        </dl>
      </More>
    )

  return (
    <>
      <Head
        title="Path forward vote: Send Frank to Space"
        description="The $OVERVIEW-weighted vote on the path forward for the Overview Effect Flight: commit to a stratospheric balloon now, keep options open and continue fundraising, or activate refunds."
      />
      <DirectoryShell
        title={votingClosed ? 'Path forward vote' : 'Choose the path forward'}
        intro={
          votingClosed
            ? '$OVERVIEW holders chose the next step for the Overview Effect Flight.'
            : '$OVERVIEW holders choose the next step for the Overview Effect Flight.'
        }
        details={
          <div className={styles.status}>
            <p>
              <b>{votingClosed ? 'Final results' : 'Voting is open'}</b>
              {votingClosed
                ? closedDate && `. Voting closed on ${longDate(closedDate)}.`
                : deadline && `. Closes on ${longDate(deadline)}.`}
            </p>
            {!failed && visibleResults.totalVoters > 0 && (
              <p>
                {votersLabel} {votingClosed ? 'voted' : 'have voted'} with{' '}
                {whole(visibleResults.totalVoted)} $OVERVIEW.
              </p>
            )}
          </div>
        }
        artwork="/assets/home-print/launch-land.webp"
      >
        <div className={styles.layout}>
          {votingClosed ? (
            <div>
              {failed ? (
                <div role="status">
                  <h2 className={home.title}>The results didn’t load</h2>
                  <p className={styles.lead}>Refresh the page to try again.</p>
                </div>
              ) : (
                <>
                  <h2 className={home.title}>
                    {winningOption
                      ? `Option ${winningOption.letter} won: ${winningOption.title}`
                      : 'No option won'}
                  </h2>
                  {previousOption && (
                    <p className={styles.text}>
                      {previousOption.id === 'abstain'
                        ? 'You abstained.'
                        : `You voted for option ${previousOption.letter}.`}
                    </p>
                  )}
                  <ResultBars
                    bars={visibleResults.results.flatMap((result) => {
                      const option = getPathVoteOption(result.optionId)
                      if (!option) return []
                      return {
                        key: result.optionId,
                        name: optionName(option),
                        percent: result.percentage,
                        detail: `${whole(result.totalVoted)} $OVERVIEW, ${
                          result.voterCount === 1 ? '1 voter' : `${result.voterCount} voters`
                        }`,
                        tone:
                          result.optionId === visibleResults.winningOptionId ? 'for' : undefined,
                      }
                    })}
                  />
                </>
              )}
            </div>
          ) : (
            <div>
              <h2 className={home.title}>Cast your vote</h2>
              <p className={styles.lead}>
                Your whole $OVERVIEW balance is your voting weight. Your tokens stay in your wallet,
                and you can change your vote until voting closes.
              </p>
              <fieldset className={styles.options}>
                <legend className="sr-only">Options</legend>
                {PATH_VOTE_OPTIONS.map((option) => (
                  <label key={option.id} className={styles.option}>
                    <input
                      type="radio"
                      name="path-vote"
                      checked={selectedOption === option.id}
                      onChange={() => setSelectedOption(option.id)}
                    />
                    <span>
                      <b>{optionName(option)}</b>
                      <span>{option.subtitle}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
              <div className={styles.cast}>
                <div>
                  <p className={styles.label}>Your $OVERVIEW</p>
                  <p className={styles.power}>
                    {userAddress
                      ? userBalance != null && Number.isFinite(userBalance)
                        ? userBalance.toLocaleString('en-US', { maximumFractionDigits: 2 })
                        : 'Loading'
                      : 'Sign in to see it'}
                  </p>
                  {previousOption && (
                    <p className={styles.good}>
                      {previousOption.id === 'abstain'
                        ? 'You abstained.'
                        : `You voted for option ${previousOption.letter}.`}
                    </p>
                  )}
                </div>
                <PrivyWeb3Button
                  label={
                    isSubmitting
                      ? 'Sending your vote'
                      : previousVote
                      ? 'Change your vote'
                      : 'Submit your vote'
                  }
                  signInLabel="Sign in to vote"
                  action={handleSubmit}
                  requiredChain={overviewChain}
                  isDisabled={
                    isSubmitting || !selectedOption || !userBalance || Math.floor(userBalance) <= 0
                  }
                  className={styles.wide}
                />
              </div>
            </div>
          )}

          {failed ? (
            !votingClosed && (
              <div role="status">
                <h2 className={styles.sub}>Voters</h2>
                <p className={styles.text}>
                  The list of voters didn’t load. Refresh the page to try again.
                </p>
              </div>
            )
          ) : (
            <div>
              <h2 className={styles.sub}>Voters</h2>
              <p className={styles.text} role={isRefreshing ? 'status' : undefined}>
                {isRefreshing
                  ? 'Updating the list'
                  : resultsRevealed
                  ? 'The number is each voter’s $OVERVIEW.'
                  : 'Choices stay hidden until voting closes.'}
              </p>
              <Votes
                emptyStateMessage={votingClosed ? 'No one voted.' : 'No one has voted yet.'}
                voteItems={visibleResults.voters.map((voter) => {
                  const option = getPathVoteOption(voter.optionId)
                  return (
                    <VoterRow
                      key={voter.address}
                      voter={voter}
                      choice={
                        resultsRevealed &&
                        option &&
                        (option.id === 'abstain' ? 'Abstained' : `Option ${option.letter}`)
                      }
                      power={whole(voter.votingPower)}
                    />
                  )
                })}
              />
            </div>
          )}
        </div>

        <section className={styles.section}>
          <h2 className={home.title}>The options</h2>
          <ul className={styles.entries}>
            {PATH_VOTE_OPTIONS.map((option) => (
              <li key={option.id} className={styles.entry}>
                <h3 className={styles.entryName}>{optionName(option)}</h3>
                <p>{option.subtitle}</p>
                <p>{option.summary}</p>
                {optionDetails(option)}
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.section}>
          <h2 className={home.title}>The proposal</h2>
          {votingClosed && (
            <p className={styles.text}>
              This is what voters were given. It describes the flight as it was when the vote
              opened.
            </p>
          )}
          <p className={styles.text}>
            After 30 days of post-fundraising carrier negotiation, we engaged 12 companies across
            the commercial space tourism industry and collected real quotes, draft contracts, flight
            profiles, and timelines. The community now chooses one of three paths: commit to a
            stratospheric balloon seat for Frank today, keep options open and continue fundraising
            toward two seats, or activate refunds.
          </p>
          <p className={styles.text}>
            Voting weight is your live $OVERVIEW balance. Your tokens never leave your wallet. Only
            your voting power is recorded.
          </p>
          <div className={styles.video}>
            <YouTubeEmbed videoId="YzecKAp9V8U" title="Community update on the flight" />
          </div>
          <dl className={styles.facts}>
            {PATH_VOTE_AT_A_GLANCE.map((item) => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>

          <More title="What we found in 30 days of talks">
            {PATH_VOTE_FINDINGS.map((finding) => (
              <Fragment key={finding.title}>
                <h3>{finding.title}</h3>
                <p>{finding.body}</p>
              </Fragment>
            ))}
            <p>
              A portion of what we received is under NDA: specific quoted prices, draft contract
              language, and some technical details are not shared publicly. Provider-by-provider
              scoring (within NDA limits) will be published as NDAs allow.
            </p>
          </More>

          <More title="How flight providers are compared">
            <dl className={styles.facts}>
              {PATH_VOTE_DILIGENCE_AXES.map((row) => (
                <div key={row.axis}>
                  <dt>{row.axis}</dt>
                  <dd>{row.criteria}</dd>
                </div>
              ))}
            </dl>
            <p>
              No provider scores top-of-class on every axis today. The job of the diligence is to
              surface the trade-offs honestly, not to declare a winner.
            </p>
          </More>

          <More title="What happens to the Candidate seat">
            <p>
              The original campaign promised a community-selected Candidate flying alongside Frank,
              chosen through a four-round merit-based process culminating in a $vMOONEY quadratic
              vote. That process is not cancelled. Its status depends on the path chosen:
            </p>
            <ul>
              <li>
                Option A: the Candidate seat is deferred, either dropped or contingent on a second
                fundraise.
              </li>
              <li>Option B: the Candidate seat remains an active goal.</li>
              <li>Option C: the Candidate process is paused indefinitely.</li>
            </ul>
          </More>
        </section>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}

export async function getStaticProps() {
  // Once closed, serve the committed snapshot and stop revalidating so the
  // published outcome is permanent. Fall back to the live tally if the flag is
  // on but no snapshot has been generated yet (avoids shipping an all-zero
  // result by mistake — run `yarn snapshot:path-vote` to fix).
  if (OVERVIEW_PATH_VOTE_CLOSED && hasPathVoteSnapshot()) {
    const snapshot = getPathVoteSnapshot()
    return {
      props: {
        voteResults: snapshot,
        tokenAddress: OVERVIEW_TOKEN_ADDRESS,
        voteClosedAt: snapshot.generatedAt,
      },
      revalidate: false,
    }
  }

  let voteResults: PathVoteResults
  let failed = false
  try {
    voteResults = await fetchPathVoteResults()
  } catch {
    voteResults = emptyPathVoteResults()
    failed = true
  }
  return {
    props: { voteResults, tokenAddress: OVERVIEW_TOKEN_ADDRESS, voteClosedAt: null, failed },
    revalidate: 60,
  }
}
