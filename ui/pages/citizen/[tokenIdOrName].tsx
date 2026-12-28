//Citizen Profile
import {
  Cog6ToothIcon,
  GlobeAltIcon,
  LockClosedIcon,
  LockOpenIcon,
  MapPinIcon,
  PencilIcon,
} from '@heroicons/react/24/outline'
import { getAccessToken } from '@privy-io/react-auth'
import TeamABI from 'const/abis/Team.json'
import {
  CITIZEN_ADDRESSES,
  PROJECT_TABLE_NAMES,
  CITIZEN_TABLE_NAMES,
  DEFAULT_CHAIN_V5,
  JOBS_TABLE_ADDRESSES,
  MARKETPLACE_TABLE_ADDRESSES,
  MARKETPLACE_TABLE_NAMES,
  MOONDAO_HAT_TREE_IDS,
  TEAM_ADDRESSES,
} from 'const/config'
import { HATS_ADDRESS } from 'const/config'
import { BLOCKED_CITIZENS } from 'const/whitelist'
import { GetServerSideProps } from 'next'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useContext, useEffect, useMemo, useState } from 'react'
import { getContract, readContract } from 'thirdweb'
import { useActiveAccount } from 'thirdweb/react'
import { trackJoinCtaClick } from '@/lib/analytics/ga4'
import CitizenContext from '@/lib/citizen/citizen-context'
import {
  isOffchainCitizen,
  useOwnPrivateProfile,
  withOwnProfile,
} from '@/lib/citizen/privateProfile/client'
import { useCitizenData } from '@/lib/citizen/useCitizenData'
import { useRenewalAlertDays } from '@/lib/citizen/useRenewalAlertDays'
import hatsSubgraphClient from '@/lib/hats/hatsSubgraphClient'
import { useTeamWearer } from '@/lib/hats/useTeamWearer'
import { PROJECT_PENDING } from '@/lib/nance/types'
import { isBlockedProject } from '@/lib/project/isBlockedProject'
import { isOwnerActive } from '@/lib/project/isOwnerActive'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { useReopenRenewalAfterOnramp } from '@/lib/subscription/renewalOnrampResume'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { citizenRowToNFT } from '@/lib/tableland/convertRow'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useNativeBalance } from '@/lib/thirdweb/hooks/useNativeBalance'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { useTotalMooneyBalance } from '@/lib/tokens/hooks/useTotalMooneyBalance'
import { useTotalVP } from '@/lib/tokens/hooks/useTotalVP'
import { getAttribute } from '@/lib/utils/nft'
import { DiscordIcon, TwitterIcon, InstagramIcon, LinkedinIcon } from '@/components/assets'
import { Hat } from '@/components/hats/Hat'
import Address from '@/components/layout/Address'
import Container from '@/components/layout/Container'
import ContentLayout from '@/components/layout/ContentLayout'
import Head from '@/components/layout/Head'
import IPFSRenderer from '@/components/layout/IPFSRenderer'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import ProfileHeaderFrame from '@/components/layout/ProfileHeaderFrame'
import SlidingCardMenu from '@/components/layout/SlidingCardMenu'
import StandardButton from '@/components/layout/StandardButton'
import Tooltip from '@/components/layout/Tooltip'
import Action from '@/components/subscription/Action'
import Card from '@/components/subscription/Card'
import CitizenActions from '@/components/subscription/CitizenActions'
import CitizenContributions from '@/components/subscription/CitizenContributions'
import CitizenProjects from '@/components/subscription/CitizenProjects'
import { CitizenRenewalStatusView } from '@/components/subscription/CitizenRenewalStatus'
import GuestActions from '@/components/subscription/GuestActions'
import LatestJobs from '@/components/subscription/LatestJobs'
import OpenVotes from '@/components/subscription/OpenVotes'
import { SubscriptionModal } from '@/components/subscription/SubscriptionModal'
import TeamListing, { TeamListing as TeamListingType } from '@/components/subscription/TeamListing'
import CitizenABI from '../../const/abis/Citizen.json'
import HatsABI from '../../const/abis/Hats.json'
import JobsABI from '../../const/abis/JobBoardTable.json'
import MarketplaceABI from '../../const/abis/MarketplaceTable.json'

function CitizenDetailPageContent({ nft: publicNft, tokenId, hats, proposals }: any) {
  const router = useRouter()
  const account = useActiveAccount()
  const address = account?.address

  const { citizen } = useContext(CitizenContext)
  // Owners see their real profile here even while it is hidden from others.
  const ownProfile = useOwnPrivateProfile(
    isOffchainCitizen(publicNft) && address?.toLowerCase() === publicNft?.owner?.toLowerCase()
  )
  const nft = useMemo(() => withOwnProfile(publicNft, ownProfile), [publicNft, ownProfile])
  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)

  const [subModalEnabled, setSubModalEnabled] = useState(false)

  const isGuest = tokenId === 'guest'

  // Contracts
  const citizenContract = useContract({
    chain: selectedChain,
    address: CITIZEN_ADDRESSES[chainSlug],
    abi: CitizenABI as any,
  })

  const teamContract = useContract({
    chain: selectedChain,
    address: TEAM_ADDRESSES[chainSlug],
    abi: TeamABI as any,
  })

  const marketplaceTableContract = useContract({
    chain: selectedChain,
    address: MARKETPLACE_TABLE_ADDRESSES[chainSlug],
    abi: MarketplaceABI as any,
  })

  const jobTableContract = useContract({
    chain: selectedChain,
    address: JOBS_TABLE_ADDRESSES[chainSlug],
    abi: JobsABI as any,
  })

  const {
    socials,
    location,
    discordLink,
    isDeleted,
    subIsValid,
    incompleteProfile,
    isLoading: isLoadingCitizenData,
  } = useCitizenData(nft, citizenContract)

  const isOwner = address?.toLowerCase() === nft?.owner?.toLowerCase()

  // The editor used to open here, so older links still ask for it this way.
  useEffect(() => {
    if (router.query.edit === '1' && isOwner) void router.replace('/citizen/edit?from=profile')
    // `router` changes identity on every navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.query.edit, isOwner])

  useReopenRenewalAfterOnramp(
    { type: 'citizen', tokenId: nft?.metadata?.id ?? nft?.id, enabled: isOwner },
    () => setSubModalEnabled(true)
  )

  // Canonical vote count (on-chain governance + legacy Snapshot), matching the
  // "Votes" XP quest. Fetched via a public endpoint so it stays in sync with
  // the quest's count instead of only reflecting legacy Snapshot votes.
  const [votesCount, setVotesCount] = useState<number | undefined>(undefined)
  useEffect(() => {
    const owner = nft?.owner
    if (!owner) {
      setVotesCount(undefined)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`/api/xp/votes-count?address=${owner}`)
        const data = await res.json()
        if (!cancelled && typeof data?.votesCount === 'number') {
          setVotesCount(data.votesCount)
        }
      } catch (err) {
        console.error('Failed to fetch votes count:', err)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [nft?.owner])

  // Balances
  const { nativeBalance } = useNativeBalance()

  const { balance: MOONEYBalance } = useTotalMooneyBalance(isGuest ? address : nft?.owner)

  const { walletVP: VMOONEYBalance } = useTotalVP(nft?.owner)

  // Subscription Data
  const [expiresAt, setExpiresAt] = useState<any>()
  useEffect(() => {
    async function checkExpiration() {
      const expiresAt = await readContract({
        contract: citizenContract,
        method: 'expiresAt' as string,
        params: [nft?.metadata?.id || ''],
      })
      setExpiresAt(expiresAt)
    }
    if (citizenContract && nft?.metadata?.id && !isGuest) checkExpiration()
  }, [citizenContract, nft?.metadata?.id, isGuest])

  const renewalAlertDays = useRenewalAlertDays(
    isOwner ? nft?.metadata?.id : undefined,
    expiresAt === undefined ? undefined : Number(expiresAt)
  )

  const hatsContract = useContract({
    chain: selectedChain,
    address: HATS_ADDRESS,
    abi: HatsABI as any,
  })

  // Marketplace Listings
  const [newListings, setNewListings] = useState<TeamListingType[]>([])
  const [isLoadingListings, setIsLoadingListings] = useState<boolean>(true)
  const [marketplaceTableName, setMarketplaceTableName] = useState<string | null>(null)

  useEffect(() => {
    async function getTableName() {
      const fallback = MARKETPLACE_TABLE_NAMES[chainSlug] || null
      if (!marketplaceTableContract) {
        setMarketplaceTableName(fallback)
        return
      }
      try {
        const name: any = await readContract({
          contract: marketplaceTableContract,
          method: 'getTableName' as string,
          params: [],
        })
        setMarketplaceTableName(name || fallback)
      } catch (error) {
        console.error('Error fetching marketplace table name:', error)
        setMarketplaceTableName(fallback)
      }
    }
    getTableName()
  }, [marketplaceTableContract, chainSlug])

  const now = Math.floor(Date.now() / 1000)
  const marketplaceStatement = marketplaceTableName
    ? `SELECT * FROM ${marketplaceTableName} WHERE (startTime = 0 OR startTime <= ${now}) AND (endTime = 0 OR endTime >= ${now}) ORDER BY id DESC LIMIT 10`
    : null

  const { data: listings, isLoading: isListingsQueryLoading } = useTablelandQuery(
    marketplaceStatement,
    {
      revalidateOnFocus: false,
    }
  )

  // If there's no query to run (table name lookup failed with no fallback), stop the skeleton
  useEffect(() => {
    if (!marketplaceStatement && marketplaceTableName !== null) {
      setIsLoadingListings(false)
    }
  }, [marketplaceStatement, marketplaceTableName])

  useEffect(() => {
    async function processListings() {
      if (!listings) return // still loading — don't clear
      if (!teamContract || listings.length === 0) {
        setNewListings([])
        setIsLoadingListings(false)
        return
      }

      const BATCH_SIZE = 5
      const DELAY_BETWEEN_BATCHES = 200
      const validListings: TeamListingType[] = []

      for (let i = 0; i < listings.length; i += BATCH_SIZE) {
        const batch = listings.slice(i, i + BATCH_SIZE)

        const batchResults = await Promise.all(
          batch.map(async (listing: TeamListingType) =>
            (await isOwnerActive({ teamId: listing.teamId, kind: 'listing', teamContract, now }))
              ? listing
              : null
          )
        )

        validListings.push(...batchResults.filter((listing: any) => listing !== null))

        if (i + BATCH_SIZE < listings.length) {
          await new Promise((resolve) => setTimeout(resolve, DELAY_BETWEEN_BATCHES))
        }
      }
      setNewListings(validListings)
      setIsLoadingListings(false)
    }

    processListings()
  }, [listings, teamContract, now])

  useChainDefault()

  const ProfileHeader = (
    <ProfileHeaderFrame
      id="citizenheader-container"
      image={
        nft?.metadata?.image ? (
          <div id="citizen-image-container" className="relative">
            <div className="w-24 h-24 sm:w-32 sm:h-32 lg:w-36 lg:h-36">
              <IPFSRenderer
                src={nft?.metadata?.image}
                className="w-full h-full object-cover rounded-2xl border-4 border-slate-500/50"
                height={250}
                width={250}
                alt="Citizen Image"
              />
            </div>
            <div id="star-asset-container" className="absolute -bottom-2 -right-2">
              <div className="bg-gradient-to-r from-yellow-400 to-orange-500 rounded-full p-1">
                <Image src="/../.././assets/icon-star.svg" alt="" width={18} height={18} />
              </div>
            </div>
          </div>
        ) : (
          <div className="w-24 h-24 sm:w-32 sm:h-32 lg:w-36 lg:h-36 bg-gradient-to-b from-slate-600/50 to-slate-700/50 rounded-2xl border-4 border-slate-500/50 flex items-center justify-center">
            <div className="text-slate-400 text-3xl">👤</div>
          </div>
        )
      }
    >
      <div id="citizen-name-container" className="flex flex-col gap-4 w-full min-w-0">
        <div id="team-name-container" className="relative flex flex-col w-full min-w-0">
          {subIsValid && isOwner && (
            <div className="absolute top-0 right-0 flex gap-2">
              <Link
                href="/citizen/edit?from=profile"
                aria-label="Edit profile"
                title="Edit profile"
                className="p-2 bg-slate-600/50 hover:bg-slate-500/50 rounded-xl transition-colors"
              >
                <PencilIcon width={24} height={24} className="text-white" />
              </Link>
              <Link
                href="/citizen/settings?from=profile"
                aria-label="Settings"
                title="Settings"
                className="p-2 bg-slate-600/50 hover:bg-slate-500/50 rounded-xl transition-colors"
              >
                <Cog6ToothIcon width={24} height={24} className="text-white" />
              </Link>
            </div>
          )}
          {nft ? (
            <h1 className="font-heading text-white text-xl sm:text-2xl font-bold mb-2 w-full max-w-full break-words [overflow-wrap:anywhere]">
              {nft?.metadata?.name}
            </h1>
          ) : (
            <></>
          )}
          <div id="profile-container" className="w-full min-w-0">
            {nft?.metadata?.description ? (
              <p className="text-slate-300 text-base leading-relaxed mb-4 w-full max-w-full break-words">
                {nft?.metadata.description || ''}
              </p>
            ) : (
              <></>
            )}
          </div>
        </div>
        <div
          id="interactions-container"
          className="flex flex-col sm:flex-row flex-wrap items-start sm:items-center gap-4 w-full min-w-0"
        >
          {(discordLink && !discordLink.includes('/users/undefined')) ||
          (socials &&
            (socials.twitter || socials.website || socials.instagram || socials.linkedin)) ? (
            <div
              id="socials-container"
              className="flex flex-wrap items-center gap-3 bg-slate-600/30 backdrop-blur-sm border border-slate-500/50 rounded-xl px-4 min-h-[52px]"
            >
              {discordLink && !discordLink.includes('/users/undefined') && (
                <Link
                  className="p-2 bg-slate-700/50 hover:bg-slate-600/50 rounded-lg transition-colors"
                  href={discordLink}
                  target="_blank"
                  passHref
                >
                  <DiscordIcon />
                </Link>
              )}
              {socials.twitter && (
                <Link
                  className="p-2 bg-slate-700/50 hover:bg-slate-600/50 rounded-lg transition-colors"
                  href={socials.twitter}
                  target="_blank"
                  passHref
                >
                  <TwitterIcon />
                </Link>
              )}
              {socials.instagram && (
                <Link
                  className="p-2 bg-slate-700/50 hover:bg-slate-600/50 rounded-lg transition-colors"
                  href={socials.instagram}
                  target="_blank"
                  passHref
                >
                  <InstagramIcon />
                </Link>
              )}
              {socials.linkedin && (
                <Link
                  className="p-2 bg-slate-700/50 hover:bg-slate-600/50 rounded-lg transition-colors"
                  href={socials.linkedin}
                  target="_blank"
                  passHref
                >
                  <LinkedinIcon />
                </Link>
              )}
              {socials.website && (
                <Link
                  className="p-2 bg-slate-700/50 hover:bg-slate-600/50 rounded-lg transition-colors"
                  href={socials.website}
                  target="_blank"
                  passHref
                >
                  <GlobeAltIcon height={20} width={20} className="text-white" />
                </Link>
              )}
            </div>
          ) : null}

          {citizen || isGuest ? (
            <div className="bg-slate-600/30 backdrop-blur-sm border border-slate-500/50 rounded-xl px-4 flex items-center h-[52px] max-w-full min-w-0">
              <Address address={isGuest ? address : nft.owner} />
            </div>
          ) : (
            <></>
          )}

          {location !== '' && citizen && (
            <div className="bg-slate-600/30 backdrop-blur-sm border border-slate-500/50 rounded-xl px-4 py-2 flex items-center gap-2 min-h-[52px] max-w-full min-w-0">
              <MapPinIcon width={20} height={20} className="flex-shrink-0 text-slate-300" />
              <Link
                className="font-heading font-semibold text-white hover:text-slate-200 transition-colors min-w-0 break-words [overflow-wrap:anywhere]"
                href="/network?tab=map"
              >
                {location.startsWith('[object') ? '' : location}
              </Link>
            </div>
          )}

          {isOwner && subIsValid && !isDeleted && expiresAt !== undefined && (
            <CitizenRenewalStatusView
              expiresAt={Number(expiresAt)}
              // Stay calm until the lookup says otherwise.
              alertDays={renewalAlertDays ?? 0}
              onRenew={() => setSubModalEnabled(true)}
              className="min-h-[52px]"
            />
          )}
        </div>
      </div>
    </ProfileHeaderFrame>
  )

  return (
    <Container>
      <ContentLayout
        description={ProfileHeader}
        preFooter={<NoticeFooter citizenNotice={isGuest} />}
        mainPadding
        mode="compact"
        popOverEffect={false}
        branded={false}
        isProfile
      >
        {/* Header and socials */}
        {/* Pass the raw `ipfs://` URI through: Head routes it to the dedicated
            Pinata gateway that actually serves MoonDAO's pins. Building an
            ipfs.io URL here made Head treat it as an already-resolved https URL
            and leave it alone, and ipfs.io 504s on MoonDAO CIDs — so every link
            preview (including the new-citizen Discord announcement) came
            through with no portrait. */}
        <Head
          // Page titles are read by analytics, so this stays the public version.
          title={publicNft?.metadata?.name}
          description={publicNft?.metadata?.description}
          image={publicNft?.metadata?.image}
        />
        {subModalEnabled && (
          <SubscriptionModal
            selectedChain={selectedChain}
            setEnabled={setSubModalEnabled}
            nft={nft}
            subscriptionContract={citizenContract}
            validPass={subIsValid}
            expiresAt={expiresAt}
            type="citizen"
          />
        )}

        {!isGuest && !citizen && !isOwner && subIsValid && !isDeleted && (
          <div className="w-full max-w-[1080px] mx-auto">
            <Action
              title="Unlock Full Profile"
              description="Become a Citizen of the Space Acceleration Network to view the full profile. Citizenship also unlocks access to the jobs board, marketplace discounts, and more benefits."
              icon={<LockOpenIcon width={30} height={30} />}
              onClick={() => {
                trackJoinCtaClick({ cta_location: 'citizen_profile', plan: 'citizen' })
                router.push('/citizen')
              }}
            />
          </div>
        )}
        {subIsValid && !isDeleted && !isGuest ? (
          <div className="flex flex-col gap-5 w-full max-w-[1080px] mx-auto pb-10">
            {!isDeleted && subIsValid && isOwner && (
              <CitizenActions
                nft={nft}
                address={address || ''}
                incompleteProfile={incompleteProfile}
                isTeamMember={hats?.length > 0}
                mooneyBalance={MOONEYBalance}
                vmooneyBalance={VMOONEYBalance}
              />
            )}
            {(citizen || isOwner) && (
              <div className="bg-gradient-to-b from-slate-700/20 to-slate-800/30 rounded-2xl border border-slate-600/30 p-6">
                <h2 className="font-heading font-semibold text-2xl text-white mb-6">Governance</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-slate-600/20 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <p className="text-lg text-slate-300">$MOONEY</p>
                      <Tooltip
                        buttonClassName="scale-75 flex-shrink-0"
                        text="$MOONEY is MoonDAO's governance token. Stake it to receive vMOONEY and gain voting power over the network's decisions."
                        compact
                      >
                        ?
                      </Tooltip>
                    </div>
                    <p className="text-3xl font-bold text-white">
                      {MOONEYBalance ? Math.round(MOONEYBalance).toLocaleString() : 0}
                    </p>
                  </div>
                  <div className="bg-slate-600/20 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <p className="text-lg text-slate-300">Voting Power</p>
                      <Tooltip
                        buttonClassName="scale-75 flex-shrink-0"
                        text="Voting power determines how much weight your vote carries in governance. It comes from staking $MOONEY into vMOONEY, where longer lock times grant more voting power."
                        compact
                      >
                        ?
                      </Tooltip>
                    </div>
                    <p className="text-3xl font-bold text-white">
                      {VMOONEYBalance ? Math.round(VMOONEYBalance).toLocaleString() : 0}
                    </p>
                  </div>
                  <div className="bg-slate-600/20 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <p className="text-lg text-slate-300">Votes</p>
                      <Tooltip
                        buttonClassName="scale-75 flex-shrink-0"
                        text="The total number of governance proposals you've voted on, including both on-chain proposals and legacy Snapshot votes."
                        compact
                      >
                        ?
                      </Tooltip>
                    </div>
                    <p className="text-3xl font-bold text-white">
                      {votesCount === undefined ? (
                        <span className="text-white/40">—</span>
                      ) : (
                        votesCount
                      )}
                    </p>
                  </div>
                </div>
                {isOwner && (
                  <div className="flex flex-col sm:flex-row mt-6 gap-4">
                    <StandardButton
                      className="flex-1 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white rounded-xl py-3 px-6 font-semibold transition-all duration-200 hover:scale-105"
                      onClick={() => router.push('/get-mooney')}
                    >
                      Get $MOONEY
                    </StandardButton>
                    <StandardButton
                      className="flex-1 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white rounded-xl py-3 px-6 font-semibold transition-all duration-200 hover:scale-105"
                      onClick={() => router.push('/lock')}
                    >
                      Get Voting Power
                    </StandardButton>
                  </div>
                )}
              </div>
            )}
            {/* Open Votes section hidden for now
            {isOwner && (
              <div className="bg-gradient-to-b from-slate-700/20 to-slate-800/30 rounded-2xl border border-slate-600/30 p-6">
                <OpenVotes proposals={proposals} />
              </div>
            )}
            */}
            {(citizen || isOwner) && hats && hats?.length > 0 && (
              <div className="bg-gradient-to-b from-slate-700/20 to-slate-800/30 rounded-2xl border border-slate-600/30 p-6">
                <h2 className="font-heading font-semibold text-2xl text-white mb-6">Teams</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Array.from(new Map(hats.map((hat: any) => [hat.teamId, hat])).values()).map(
                    (hat: any) => (
                      <div
                        key={hat.teamId}
                        className="bg-slate-600/20 rounded-xl p-3 hover:bg-slate-600/30 transition-colors"
                      >
                        <Hat
                          selectedChain={selectedChain}
                          hat={hat}
                          hatsContract={hatsContract}
                          teamImage
                          teamContract={teamContract}
                          compact
                        />
                      </div>
                    )
                  )}
                </div>
              </div>
            )}
            {nft?.owner && <CitizenProjects ownerAddress={nft.owner} />}
            {nft?.owner && <CitizenContributions ownerAddress={nft.owner} isOwner={isOwner} />}
            {isOwner && (
              <>
                <div className="bg-gradient-to-b from-slate-700/20 to-slate-800/30 rounded-2xl border border-slate-600/30 p-6">
                  <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5 mb-6">
                    <h2 className="font-heading font-semibold text-2xl text-white">
                      Newest Listings
                    </h2>
                    <StandardButton
                      className="min-w-[200px] gradient-2 rounded-[5vmax] rounded-bl-[10px]"
                      onClick={() => router.push('/marketplace')}
                    >
                      See More
                    </StandardButton>
                  </div>
                  <SlidingCardMenu>
                    <div id="new-marketplace-listings-container" className="flex gap-4">
                      {isLoadingListings ? (
                        Array.from({ length: 4 }).map((_, i) => (
                          <div
                            key={`skeleton-${i}`}
                            className="w-56 flex-shrink-0 h-[420px] rounded-xl bg-slate-700/40 animate-pulse"
                          />
                        ))
                      ) : newListings.length === 0 ? (
                        <p className="text-slate-400 text-sm py-4">
                          No active listings at the moment.
                        </p>
                      ) : (
                        newListings.map((listing, i) => (
                          <div key={`team-listing-${i}`} className="flex-shrink-0">
                            <TeamListing
                              listing={listing}
                              selectedChain={selectedChain}
                              teamContract={teamContract}
                              marketplaceTableContract={marketplaceTableContract}
                              teamName
                              isCitizen={true}
                            />
                          </div>
                        ))
                      )}
                    </div>
                  </SlidingCardMenu>
                </div>
                <div className="bg-gradient-to-b from-slate-700/20 to-slate-800/30 rounded-2xl border border-slate-600/30 p-6">
                  <LatestJobs teamContract={teamContract} jobTableContract={jobTableContract} />
                </div>
              </>
            )}
          </div>
        ) : isGuest ? (
          <>
            <GuestActions
              address={address}
              nativeBalance={nativeBalance}
              citizenContract={citizenContract}
            />
          </>
        ) : (
          // Subscription expired
          <div className="bg-gradient-to-b from-red-900/20 to-red-800/30 rounded-2xl border border-red-600/30 p-6 mb-10">
            <div className="text-center">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-500/20 flex items-center justify-center">
                <LockClosedIcon className="w-8 h-8 text-red-400" />
              </div>
              <h3 className="text-xl font-heading font-semibold text-white mb-2">
                {isDeleted ? 'Profile Deleted' : 'Subscription Expired'}
              </h3>
              <p className="text-slate-300">
                {isDeleted
                  ? isOwner
                    ? `You deleted your profile data. You’re still a citizen, and you can fill it in again any time.`
                    : `This profile has been deleted. Please sign in as the owner to submit new data.`
                  : isOwner
                  ? `Your citizenship has expired. Extend it to restore your profile and the rest of your citizen benefits.`
                  : `The profile has expired. Please sign in as the owner to extend it.`}
              </p>
              {isDeleted && isOwner && (
                <Link
                  href="/citizen/edit?from=profile"
                  className="mt-5 inline-block gradient-2 rounded-full py-3 px-8 text-white font-medium"
                >
                  Fill in your profile
                </Link>
              )}
              {!isDeleted && isOwner && (
                <button
                  className="mt-5 gradient-2 rounded-full py-3 px-8 text-white font-medium"
                  onClick={() => setSubModalEnabled(true)}
                >
                  Extend Citizenship
                </button>
              )}
            </div>
          </div>
        )}
      </ContentLayout>
    </Container>
  )
}

async function getTeamWearerServerSide(chain: any, teamContract: any, address: any) {
  try {
    if (!address) return []

    const chainSlug = getChainSlug(chain)

    // Get wearer hats from subgraph
    const hats = await hatsSubgraphClient.getWearer({
      chainId: chain.id,
      wearerAddress: address,
      props: {
        currentHats: {
          props: {
            tree: {},
            admin: {
              admin: {
                admin: {},
              },
            },
          },
        },
      },
    })

    if (hats.currentHats) {
      // Filter hats to only include hats that are in the MoonDAO hat tree
      const moondaoHats = hats.currentHats.filter(
        (hat: any) => hat.tree.id === MOONDAO_HAT_TREE_IDS[chainSlug]
      )

      // Add the teamId to each hat
      const moondaoHatsWithTeamId = await Promise.all(
        moondaoHats.map(async (hat: any) => {
          const teamIdFromHat = await readContract({
            contract: teamContract,
            method: 'adminHatToTokenId' as string,
            params: [hat.id],
          })
          const teamIdFromAdmin = hat.admin?.id
            ? await readContract({
                contract: teamContract,
                method: 'adminHatToTokenId' as string,
                params: [hat.admin.id],
              })
            : null
          const teamIdFromAdminAdmin = hat.admin?.admin?.id
            ? await readContract({
                contract: teamContract,
                method: 'adminHatToTokenId' as string,
                params: [hat.admin.admin.id],
              })
            : null
          const teamIdFromAdminAdminAdmin = hat.admin?.admin?.admin?.id
            ? await readContract({
                contract: teamContract,
                method: 'adminHatToTokenId' as string,
                params: [hat.admin.admin.admin.id],
              })
            : null

          let teamId
          if (+teamIdFromHat.toString() !== 0) {
            teamId = teamIdFromHat
          } else if (teamIdFromAdmin && +teamIdFromAdmin.toString() !== 0) {
            teamId = teamIdFromAdmin
          } else if (teamIdFromAdminAdmin && +teamIdFromAdminAdmin.toString() !== 0) {
            teamId = teamIdFromAdminAdmin
          } else if (teamIdFromAdminAdminAdmin && +teamIdFromAdminAdminAdmin.toString() !== 0) {
            teamId = teamIdFromAdminAdminAdmin
          } else {
            teamId = 0
          }

          if (+teamId.toString() === 0) {
            return null
          }
          return {
            ...hat,
            teamId: teamId.toString(),
          }
        })
      ).then((results) => results.filter((result) => result !== null))

      return moondaoHatsWithTeamId
    } else {
      return []
    }
  } catch (err) {
    console.error(err)
    return []
  }
}

export default function CitizenDetailPage(props: any) {
  return <CitizenDetailPageContent {...props} />
}

export const getServerSideProps: GetServerSideProps = async ({ params }) => {
  const tokenIdOrName: any = params?.tokenIdOrName

  let nft, tokenId: any
  if (tokenIdOrName === 'guest') {
    nft = {
      metadata: {
        name: 'Your Name Here',
        description:
          'Start your journey with the Space Acceleration Network by becoming a Citizen to unlock a myriad of benefits.',
        image: '/assets/citizen-default.png',
        uri: '',
        id: 'guest',
        attributes: [
          {
            trait_type: 'location',
            value: '',
          },
          {
            trait_type: 'view',
            value: 'public',
          },
        ],
      },
      owner: '',
    }

    tokenId = 'guest'
  } else {
    const chain = DEFAULT_CHAIN_V5
    const chainSlug = getChainSlug(chain)

    // Resolve the token id without scanning the entire citizen table. Citizen
    // pretty links are always `<name-slug>-<tokenId>` (allHaveTokenId), so the
    // id is the final dash-separated segment of the slug.
    if (!Number.isNaN(Number(tokenIdOrName))) {
      tokenId = tokenIdOrName
    } else {
      const lastSegment = String(tokenIdOrName).split('-').pop()
      if (lastSegment && lastSegment !== '' && !Number.isNaN(Number(lastSegment))) {
        tokenId = lastSegment
      }
    }

    if (tokenId === undefined) {
      return {
        notFound: true,
      }
    }

    const statement = `SELECT * FROM ${CITIZEN_TABLE_NAMES[chainSlug]} WHERE id = ${Number(
      tokenId
    )} LIMIT 1`
    const { mergePrivateProfiles } = await import('@/lib/citizen/privateProfile/read')
    const rows = await mergePrivateProfiles(((await queryTable(chain, statement)) ?? []) as any[])
    const citizen = rows?.[0]

    if (!citizen) {
      return {
        notFound: true,
      }
    }

    // Reject stale or incorrect pretty links, matching the strictness of the
    // previous full-table slug lookup.
    if (Number.isNaN(Number(tokenIdOrName))) {
      const expectedSlug = generatePrettyLinkWithId(citizen.name, citizen.id)
      if (expectedSlug !== String(tokenIdOrName).toLowerCase()) {
        // A private profile's name can be hidden or changed at any time, so an
        // old link leads to the plain page instead of breaking.
        if (citizen.offchain) {
          return { redirect: { destination: `/citizen/${citizen.id}`, permanent: false } }
        }
        return {
          notFound: true,
        }
      }
    }

    const nft = citizenRowToNFT(citizen)

    if (!nft || BLOCKED_CITIZENS.has(Number(nft?.metadata?.id))) {
      return {
        notFound: true,
      }
    }

    const hatsSubgraphClient = (await import('@/lib/hats/hatsSubgraphClient')).default
    const { MOONDAO_HAT_TREE_IDS } = await import('const/config')
    const { processHatsWithTeamData } = await import('@/lib/hats/batchHatOperations')

    let hats: any[] = []

    try {
      const wearerData = await hatsSubgraphClient.getWearer({
        chainId: chain.id,
        wearerAddress: nft.owner,
        props: {
          currentHats: {
            props: {
              tree: {},
              admin: {
                admin: {
                  admin: {},
                },
              },
            },
          },
        },
      })

      if (wearerData.currentHats) {
        // Filter to MoonDAO hats only
        const moondaoHats = wearerData.currentHats.filter(
          (hat: any) => hat.tree.id === MOONDAO_HAT_TREE_IDS[chainSlug]
        )

        // Batch process all hats to get team IDs
        hats = await processHatsWithTeamData(chain, moondaoHats)
      }
    } catch (error) {
      hats = []
    }

    const proposalsStatement = `SELECT * FROM ${PROJECT_TABLE_NAMES[chainSlug]} WHERE active = ${PROJECT_PENDING}`
    const proposalRows = await queryTable(chain, proposalsStatement)
    const proposals = Array.isArray(proposalRows)
      ? proposalRows.filter((project) => !isBlockedProject(project))
      : []

    return {
      props: {
        nft,
        tokenId,
        hats,
        proposals,
      },
    }
  }

  return {
    props: {
      nft,
      tokenId,
      hats: [],
      proposals: [],
    },
  }
}
