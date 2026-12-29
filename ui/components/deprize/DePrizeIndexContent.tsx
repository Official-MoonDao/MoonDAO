import { useLogin } from '@privy-io/react-auth'
import Link from 'next/link'
import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useActiveAccount } from 'thirdweb/react'
import { eth_getBalance, getRpcClient } from 'thirdweb/rpc'
import { CAPABILITY_LADDER, isLadderGoal } from '@/lib/deprize/capabilityLadder'
import { getFeaturedLiveDePrizeId, isDePrizeGoalMarketBound } from '@/lib/deprize/competitions'
import { DEPRIZE_AVAILABILITY_LEGEND, deprizeOgDescription, UNIT } from '@/lib/deprize/constants'
import { spendableFromBalanceEth } from '@/lib/deprize/gas-reserve'
import type { DePrizePageProps } from '@/lib/deprize/pageEligibility'
import { BASE_ARTWORK } from '@/lib/deprize/presentation'
import { deprizeReadChain, deprizeReadClient } from '@/lib/deprize/read'
import { orgById, projectById, SEED_ATLAS } from '@/lib/lunar-atlas'
import { goalIndexCategory, PROJECT_TYPE_LABEL } from '@/lib/lunar-atlas/display'
import type { ProjectType, SharedGoal } from '@/lib/lunar-atlas/types'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import ExternalMarketsSection from '@/components/deprize/ExternalMarketsSection'
import HeroCarousel, { type HeroSlide } from '@/components/deprize/HeroCarousel'
import LiveDePrizeHero from '@/components/deprize/LiveDePrizeHero'
import PrizeShell from '@/components/deprize/PrizeShell'
import RaceMarketCard, { type IndexTab } from '@/components/deprize/RaceMarketCard'
import { TOUCH } from '@/components/deprize/detail/primitives'
import DirectoryEmpty from '@/components/directory/DirectoryEmpty'
import DirectorySearch from '@/components/directory/DirectorySearch'
import DirectorySelect from '@/components/directory/DirectorySelect'
import Segmented from '@/components/directory/Segmented'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import p from './Prize.module.css'

type Race = { goal: SharedGoal; competitors: { project: any; organization: any }[] }

export default function DePrizeIndexContent({ restricted }: DePrizePageProps) {
  // Follow the app's live selected chain (wallet / header dropdown), not the
  // build-time default — otherwise switching networks never re-queries DePrize.
  const { selectedChain: chain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(chain)
  const account = useActiveAccount()
  const userAddress = account?.address
  const { login } = useLogin()

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<ProjectType | 'all'>('all')
  const [activeTab, setActiveTab] = useState<IndexTab>('all')
  const [refreshNonce, setRefreshNonce] = useState(0)
  const [spendableEth, setSpendableEth] = useState(0)
  const [positionsMap, setPositionsMap] = useState<Record<string, boolean>>({})

  // Capability races Moon Base Zero tracks, plus any other market-bearing
  // shared goal (Touchdown is a live landing prize; Night Shift is a chamber
  // night-power prize — neither is a tech-tree site). The index stays
  // atlas-sourced so it cannot drift into on-chain registry fixtures.
  const races = useMemo<Race[]>(() => {
    return (
      SEED_ATLAS.sharedGoals
        // Crewed HLS is the same landing question as Touchdown. Keep Touchdown.
        // The crewed terrain vehicle was registered as Sepolia id 4 by mistake
        // and is withdrawn; First Tracks is the rover prize.
        .filter((g) => g.id !== 'shared-crewed-lander' && g.id !== 'shared-lunar-rover')
        .filter((g) => !!g.category || !!g.market)
        .map((goal) => ({
          goal,
          competitors: goal.projectIds
            .map((id) => {
              const project = projectById(SEED_ATLAS, id)
              if (!project) return undefined
              return { project, organization: orgById(SEED_ATLAS, project.orgId) }
            })
            .filter((c): c is { project: any; organization: any } => !!c),
        }))
        .filter((r) => r.competitors.length > 0)
    )
  }, [])

  const categories = useMemo(() => {
    const set = new Set<ProjectType>()
    races.forEach((r) => {
      const listed = goalIndexCategory(r.goal)
      if (listed) set.add(listed)
    })
    return Array.from(set).sort((a, b) =>
      PROJECT_TYPE_LABEL[a].localeCompare(PROJECT_TYPE_LABEL[b])
    )
  }, [races])

  const filteredRaces = useMemo(() => {
    const q = search.trim().toLowerCase()
    return races
      .filter((r) => {
        if (category !== 'all' && goalIndexCategory(r.goal) !== category) return false
        if (!q) return true
        if (r.goal.title.toLowerCase().includes(q)) return true
        return r.competitors.some((c) => c.project.name.toLowerCase().includes(q))
      })
      .sort((a, b) => {
        const aLive = isDePrizeGoalMarketBound(chainSlug, a.goal.id)
        const bLive = isDePrizeGoalMarketBound(chainSlug, b.goal.id)
        if (aLive === bLive) return 0
        return aLive ? -1 : 1
      })
  }, [races, search, category, chainSlug])

  const liveRaces = useMemo(
    () => filteredRaces.filter((r) => isDePrizeGoalMarketBound(chainSlug, r.goal.id)),
    [filteredRaces, chainSlug]
  )
  // Touchdown is the live prize with a real pool. It takes the full row;
  // the other live races sit on the row under it.
  const featuredLiveRace = useMemo(
    () => liveRaces.find((race) => race.goal.id === 'shared-next-landing'),
    [liveRaces]
  )
  const otherLiveRaces = useMemo(
    () => liveRaces.filter((race) => race.goal.id !== 'shared-next-landing'),
    [liveRaces]
  )
  // Next prizes on the ladder come before the rest of the plan.
  const plannedRaces = useMemo(
    () =>
      filteredRaces
        .filter((race) => !isDePrizeGoalMarketBound(chainSlug, race.goal.id))
        .sort((a, b) => Number(isLadderGoal(b.goal.id)) - Number(isLadderGoal(a.goal.id))),
    [filteredRaces, chainSlug]
  )

  // Touchdown is the headliner. Unlisted competitions stay off this page.
  // Any other unbound live market can sit behind it in the carousel.
  const featuredLiveId = useMemo(() => getFeaturedLiveDePrizeId(chainSlug), [chainSlug])

  // Only the cards on screen count: a card the search hides keeps its last answer.
  const positionsCount = useMemo(
    () => filteredRaces.filter((race) => positionsMap[race.goal.id]).length,
    [filteredRaces, positionsMap]
  )
  const handleHasPosition = (sharedGoalId: string, has: boolean) => {
    setPositionsMap((prev) =>
      prev[sharedGoalId] === has ? prev : { ...prev, [sharedGoalId]: has }
    )
  }

  const readChain = useMemo(() => deprizeReadChain(chain.id), [chain.id])

  // Spendable native ETH for the real BetModal (keep a little back for gas).
  useEffect(() => {
    if (!account?.address) {
      setSpendableEth(0)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const bal = await eth_getBalance(
          getRpcClient({ client: deprizeReadClient, chain: readChain }),
          { address: account.address }
        )
        if (!cancelled) {
          setSpendableEth(spendableFromBalanceEth(Number(bal) / Number(UNIT), readChain.id))
        }
      } catch {
        if (!cancelled) setSpendableEth(0)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [account?.address, readChain, refreshNonce])

  // Default-deny real betting from the SSR DePrize verdict. Unknown country
  // arrives as restricted=true (getDePrizePageEligibility). Demo markets are
  // unaffected — RaceMarketCard never gates them on this reason. The sentence
  // itself is only in the prediction modal.
  const bettingBlockedReason = restricted || undefined

  // "/" jumps to search, as on Polymarket.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return
      const field = document.querySelector<HTMLInputElement>('#prizes input[name="search"]')
      if (!field) return
      e.preventDefault()
      field.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const filtered = category !== 'all' || !!search.trim()
  const clearFilters = () => {
    setSearch('')
    setCategory('all')
  }

  const raceCardProps = {
    chain,
    chainSlug,
    account,
    userAddress,
    spendableEth,
    refreshNonce,
    activeTab,
    bettingBlockedReason,
    onConnectWallet: () => login(),
    onHasPosition: handleHasPosition,
    onDone: () => setRefreshNonce((n) => n + 1),
  }

  const heroSlides: HeroSlide[] = []
  if (featuredLiveRace) {
    heroSlides.push({
      key: featuredLiveRace.goal.id,
      render: (shown) => (
        <RaceMarketCard
          goal={featuredLiveRace.goal}
          competitors={featuredLiveRace.competitors}
          {...raceCardProps}
          variant="featured"
          active={shown}
        />
      ),
    })
  }
  if (featuredLiveId !== undefined) {
    heroSlides.push({
      key: `live-${featuredLiveId}`,
      render: (shown) => (
        <LiveDePrizeHero
          deprizeId={featuredLiveId}
          chain={chain}
          chainSlug={chainSlug}
          account={account}
          userAddress={userAddress}
          spendableEth={spendableEth}
          bettingBlockedReason={bettingBlockedReason}
          onDone={() => setRefreshNonce((n) => n + 1)}
          active={shown}
        />
      ),
    })
  }

  const raceCards = (list: Race[]) =>
    list.map(({ goal, competitors }) => (
      <RaceMarketCard key={goal.id} goal={goal} competitors={competitors} {...raceCardProps} />
    ))

  return (
    <>
      <Head
        title="DePrize"
        description={deprizeOgDescription('Predict who reaches each lunar milestone first.')}
      />
      <PrizeShell
        artwork={BASE_ARTWORK}
        header={
          <>
            <h1 className={`${home.display} ${p.name}`}>DePrize</h1>
            <p className={p.question}>
              Predict who reaches each lunar milestone first. It’s free, and you don’t need any ETH.
            </p>
            <div className={p.headActions}>
              <CitizenButton href="/deprize/how-it-works" variant="ghost">
                How it works
              </CitizenButton>
            </div>
          </>
        }
      >
        <div id="prizes" className={p.controls}>
          <Segmented
            label="Which prizes to show"
            value={activeTab}
            onChange={setActiveTab}
            options={[
              { value: 'all', label: 'All prizes' },
              { value: 'positions', label: 'My positions', count: account ? positionsCount : 0 },
            ]}
          />
          <DirectorySelect
            label="Category"
            value={category}
            onChange={(value) => setCategory(value as ProjectType | 'all')}
            options={[
              { value: 'all', label: 'All categories' },
              ...categories.map((c) => ({ value: c, label: PROJECT_TYPE_LABEL[c] })),
            ]}
          />
          <DirectorySearch
            value={search}
            onChange={setSearch}
            placeholder="Search prizes or teams"
          />
        </div>

        {activeTab === 'positions' && !account ? (
          <DirectoryEmpty
            message="Sign in to see the teams you’ve backed"
            action={{ label: 'Sign in', onClick: () => login() }}
          />
        ) : activeTab === 'positions' ? (
          <>
            <div className={p.grid}>{raceCards(filteredRaces)}</div>
            {positionsCount === 0 && (
              <DirectoryEmpty
                message={
                  filtered ? 'None of your positions match' : 'You haven’t backed a team yet'
                }
                action={
                  filtered
                    ? { label: 'Clear the search', onClick: clearFilters }
                    : { label: 'See all prizes', onClick: () => setActiveTab('all') }
                }
              />
            )}
          </>
        ) : (
          <>
            {heroSlides.length > 0 && <HeroCarousel slides={heroSlides} />}

            {otherLiveRaces.length > 0 && (
              <PrizeSection heading="Also live" headingId="deprize-live-heading">
                <div className={p.grid}>{raceCards(otherLiveRaces)}</div>
              </PrizeSection>
            )}

            {plannedRaces.length > 0 && (
              <PrizeSection
                heading="Planned"
                headingId="deprize-planned-heading"
                note="No market yet. These are the next milestones and the teams working on them."
              >
                <div className={`${p.grid} ${p.gridOfThree}`}>{raceCards(plannedRaces)}</div>
              </PrizeSection>
            )}

            {filteredRaces.length === 0 && featuredLiveId === undefined && (
              <DirectoryEmpty
                message="No prizes match"
                action={{ label: 'Clear the search', onClick: clearFilters }}
              />
            )}

            {!filtered && <ExternalMarketsSection />}
          </>
        )}

        <section aria-labelledby="deprize-about-heading" className={p.section}>
          <h2 id="deprize-about-heading" className={`${home.title} ${p.sectionTitle}`}>
            What a DePrize is
          </h2>
          <p id="deprize-intro" className={p.note}>
            A DePrize is a market on who reaches a lunar capability first. Predictions are free.
            Where available, optional ETH bets grow the prize for the team that wins.{' '}
            {DEPRIZE_AVAILABILITY_LEGEND}
          </p>
          <div className={p.links}>
            <Link href="/deprize/how-it-works" className={`${p.link} ${TOUCH}`}>
              How it works
            </Link>
            {CAPABILITY_LADDER.filter((rung) => rung.sharedGoalId).map((rung) => (
              <a
                key={rung.key}
                href={`/moonbase?race=${rung.sharedGoalId}`}
                className={`${p.link} ${TOUCH}`}
              >
                {rung.label} in Moonbase
              </a>
            ))}
          </div>
        </section>
      </PrizeShell>
    </>
  )
}

function PrizeSection({
  heading,
  headingId,
  note,
  children,
}: {
  heading: string
  headingId: string
  note?: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={headingId} className={p.section}>
      <h2 id={headingId} className={`${home.title} ${p.sectionTitle}`}>
        {heading}
      </h2>
      {note && <p className={p.sectionNote}>{note}</p>}
      {children}
    </section>
  )
}
