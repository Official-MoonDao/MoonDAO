// Team Profile Page
import {
  BanknotesIcon,
  BuildingStorefrontIcon,
  ClipboardDocumentListIcon,
  GlobeAltIcon,
  PencilIcon,
} from '@heroicons/react/24/outline'
import CitizenABI from 'const/abis/Citizen.json'
import HatsABI from 'const/abis/Hats.json'
import JBV5Controller from 'const/abis/JBV5Controller.json'
import JBV5Directory from 'const/abis/JBV5Directory.json'
import JBV5Tokens from 'const/abis/JBV5Tokens.json'
import JobTableABI from 'const/abis/JobBoardTable.json'
import MarketplaceTableABI from 'const/abis/MarketplaceTable.json'
import MissionCreator from 'const/abis/MissionCreator.json'
import MissionTableABI from 'const/abis/MissionTable.json'
import TeamABI from 'const/abis/Team.json'
import {
  CITIZEN_ADDRESSES,
  TEAM_ADDRESSES,
  HATS_ADDRESS,
  JOBS_TABLE_ADDRESSES,
  MARKETPLACE_TABLE_ADDRESSES,
  DEFAULT_CHAIN_V5,
  JBV5_CONTROLLER_ADDRESS,
  JBV5_TOKENS_ADDRESS,
  MISSION_TABLE_ADDRESSES,
  JBV5_DIRECTORY_ADDRESS,
  MISSION_CREATOR_ADDRESSES,
  EB_TEAM_ID,
} from 'const/config'
import { BLOCKED_TEAMS } from 'const/whitelist'
import { GetServerSideProps } from 'next'
import { useRouter } from 'next/router'
import { useContext, useMemo, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { useSubHats } from '@/lib/hats/useSubHats'
import useUniqueHatWearers from '@/lib/hats/useUniqueHatWearers'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import { formatDate, getJobHref } from '@/lib/jobs/jobMetadata'
import { openRoles, RoleSummary } from '@/lib/jobs/roleSummary'
import { getListingAvailability, getListingHref } from '@/lib/marketplace/listing'
import { readSafeOwners } from '@/lib/safe/readSafeOwners'
import useSafe from '@/lib/safe/useSafe'
import { useReopenRenewalAfterOnramp } from '@/lib/subscription/renewalOnrampResume'
import { fetchTeamActivity } from '@/lib/team/teamActivity'
import { resolveTeamIdFromPrettyLink } from '@/lib/team/teamPrettyLinks'
import { useTeamData } from '@/lib/team/useTeamData'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import useContract from '@/lib/thirdweb/hooks/useContract'
import useRead from '@/lib/thirdweb/hooks/useRead'
import { getLinkLabel } from '@/lib/utils/socialLinks'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { TwitterIcon } from '@/components/assets'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import RoleList from '@/components/jobs/RoleList'
import CommunicationsIcon from '@/components/layout/CommunicationsIcon'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import ListingCard from '@/components/marketplace/ListingCard'
import marketplace from '@/components/marketplace/Marketplace.module.css'
import profile from '@/components/profile/Profile.module.css'
import ProfileLink from '@/components/profile/ProfileLink'
import ProfileSection from '@/components/profile/ProfileSection'
import ProfileShell, { type ProfileFact } from '@/components/profile/ProfileShell'
import Action from '@/components/subscription/Action'
import EBRewards from '@/components/subscription/EBRewards'
import { SubscriptionModal } from '@/components/subscription/SubscriptionModal'
import TeamRenewalNotice from '@/components/subscription/TeamRenewalNotice'
import TeamJobModal from '@/components/subscription/TeamJobModal'
import TeamJobs from '@/components/subscription/TeamJobs'
import type { TeamListing } from '@/components/subscription/TeamListing'
import TeamManageMembers from '@/components/subscription/TeamManageMembers'
import TeamMarketplace from '@/components/subscription/TeamMarketplace'
import TeamMarketplaceListingModal from '@/components/subscription/TeamMarketplaceListingModal'
import TeamMembers from '@/components/subscription/TeamMembers'
import TeamMetadataModal from '@/components/subscription/TeamMetadataModal'
import TeamMissions from '@/components/subscription/TeamMissions'
import TeamTreasury from '@/components/subscription/TeamTreasury'

function TeamDetailPageContent({ tokenId, nft, safeOwners, initialRoles, initialListings }: any) {
  const router = useRouter()
  const account = useActiveAccount()
  const address = account?.address
  //privy
  const { selectedChain, setSelectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const { citizen } = useContext(CitizenContext)
  const [teamMetadataModalEnabled, setTeamMetadataModalEnabled] = useState(false)
  const [teamSubscriptionModalEnabled, setTeamSubscriptionModalEnabled] = useState(false)
  const [teamJobModalEnabled, setTeamJobModalEnabled] = useState(false)
  const [teamListingModalEnabled, setTeamListingModalEnabled] = useState(false)

  const hatsContract = useContract({
    address: HATS_ADDRESS,
    abi: HatsABI,
    chain: selectedChain,
  })

  const teamContract = useContract({
    address: TEAM_ADDRESSES[chainSlug],
    abi: TeamABI,
    chain: selectedChain,
  })

  const citizenContract = useContract({
    address: CITIZEN_ADDRESSES[chainSlug],
    abi: CitizenABI,
    chain: selectedChain,
  })

  const jobTableContract = useContract({
    address: JOBS_TABLE_ADDRESSES[chainSlug],
    abi: JobTableABI,
    chain: selectedChain,
  })

  const marketplaceTableContract = useContract({
    address: MARKETPLACE_TABLE_ADDRESSES[chainSlug],
    abi: MarketplaceTableABI,
    chain: selectedChain,
  })

  const missionTableContract = useContract({
    address: MISSION_TABLE_ADDRESSES[chainSlug],
    abi: MissionTableABI,
    chain: selectedChain,
  })

  const missionCreatorContract = useContract({
    address: MISSION_CREATOR_ADDRESSES[chainSlug],
    abi: MissionCreator.abi,
    chain: selectedChain,
  })

  const jbControllerContract = useContract({
    address: JBV5_CONTROLLER_ADDRESS,
    abi: JBV5Controller.abi,
    chain: selectedChain,
  })

  const jbDirectoryContract = useContract({
    address: JBV5_DIRECTORY_ADDRESS,
    abi: JBV5Directory.abi,
    chain: selectedChain,
  })

  const jbTokensContract = useContract({
    address: JBV5_TOKENS_ADDRESS,
    abi: JBV5Tokens.abi,
    chain: selectedChain,
  })

  const fetchActivityData = useMemo(
    () => ({
      teamId: tokenId,
      selectedChain,
      jobTableContract,
      marketplaceTableContract,
      missionTableContract,
      jbControllerContract,
    }),
    [
      tokenId,
      selectedChain,
      jobTableContract,
      marketplaceTableContract,
      missionTableContract,
      jbControllerContract,
    ]
  )

  const {
    socials,
    isPublic,
    isDeleted,
    hatTreeId,
    adminHatId,
    managerHatId,
    isManager,
    isTableOperator,
    isSuperManager,
    subIsValid,
    isLoading: isLoadingTeamData,
    hasFullAccess,
    jobs,
    listings,
    missions,
    refreshJobs,
    refreshListings,
  } = useTeamData(teamContract, hatsContract, nft, citizen, fetchActivityData)

  const hats = useSubHats(selectedChain, adminHatId, true)
  const wearers = useUniqueHatWearers(hats)

  const safeData = useSafe(nft?.owner)

  // The SSR-prerendered `safeOwners` is best-effort and comes back empty
  // whenever the Safe/RPC lookup blips at build time. Fall back to the
  // client-side owners from `useSafe` so the signer list and the
  // signer-gated pending-transactions UI keep working.
  const resolvedSafeOwners =
    safeOwners && safeOwners.length > 0 ? safeOwners : safeData?.owners || []

  const isSigner = resolvedSafeOwners.some(
    (owner: string) => owner.toLowerCase() === (address || '').toLowerCase()
  )

  useReopenRenewalAfterOnramp(
    {
      type: 'team',
      tokenId: nft?.metadata?.id ?? nft?.id,
      enabled: Boolean(isManager || (address && address === nft?.owner)),
    },
    () => setTeamSubscriptionModalEnabled(true)
  )

  // Only citizens (or team managers / owners / signers) can see team content
  const canViewContent = !!(
    citizen ||
    isManager ||
    isTableOperator ||
    isSigner ||
    address === nft.owner
  )

  //Subscription Data
  const { data: expiresAt } = useRead({
    contract: teamContract,
    method: 'expiresAt',
    params: [tokenId],
  })

  const isOwner = Boolean(address) && address === nft.owner
  const canExtend = isManager || isOwner
  const canEditProfile = subIsValid && isManager
  // Managers and super managers get the lists they can edit, expired posts included.
  const canEditPosts = isManager || isTableOperator
  const isActive = subIsValid && !isDeleted

  // The server's lists paint first. The browser's stand in when the server couldn't read them.
  const roles: RoleSummary[] = initialRoles ?? openRoles(jobs || [])
  const itemsForSale: TeamListing[] =
    initialListings ??
    (listings || []).filter((listing) => getListingAvailability(listing).status === 'live')
  const canSeeMembers = isActive && canViewContent
  const canManageMembers = (isManager || isSuperManager) && hats?.[0]?.id

  const facts: ProfileFact[] = isActive
    ? [
        {
          count: wearers?.length || 0,
          one: 'member',
          many: 'members',
          href: canSeeMembers ? '#team-members' : undefined,
        },
        { count: roles.length, one: 'open role', many: 'open roles', href: '#team-jobs' },
        {
          count: itemsForSale.length,
          one: 'item for sale',
          many: 'items for sale',
          href: '#team-marketplace',
        },
        {
          count: missions?.length || 0,
          one: 'mission',
          many: 'missions',
          href: canSeeMembers ? '#team-missions' : undefined,
        },
      ]
    : []

  useChainDefault()

  const headerLinks = (
    <>
      {socials?.website && (
        <ProfileLink href={socials.website} label="Website" icon={<GlobeAltIcon />} />
      )}
      {socials?.twitter && <ProfileLink {...socials.twitter} icon={<TwitterIcon />} />}
      {socials?.communications && (
        <ProfileLink
          href={socials.communications}
          label={getLinkLabel(socials.communications)}
          icon={<CommunicationsIcon url={socials.communications} />}
        />
      )}
      {canEditProfile && (
        <button
          type="button"
          className={profile.chip}
          onClick={() => setTeamMetadataModalEnabled(true)}
        >
          <PencilIcon />
          Edit profile
        </button>
      )}
      {canExtend && expiresAt && (
        <button
          type="button"
          id="extend-sub-button"
          className={profile.chip}
          onClick={() => setTeamSubscriptionModalEnabled(true)}
        >
          {Number(expiresAt) * 1000 > Date.now() ? 'Extend' : 'Renew'} plan (
          {formatDate(Number(expiresAt))})
        </button>
      )}
    </>
  )

  return (
    <>
      <Head
        title={nft.metadata.name}
        description={nft.metadata.description || undefined}
        image={nft.metadata.image ? getIPFSGateway(nft.metadata.image) : undefined}
      />

      {teamSubscriptionModalEnabled && (
        <SubscriptionModal
          selectedChain={selectedChain}
          setEnabled={setTeamSubscriptionModalEnabled}
          nft={nft}
          validPass={subIsValid}
          expiresAt={expiresAt}
          subscriptionContract={teamContract}
          type="team"
        />
      )}
      {teamMetadataModalEnabled && (
        <TeamMetadataModal
          account={account}
          nft={nft}
          selectedChain={selectedChain}
          setEnabled={setTeamMetadataModalEnabled}
        />
      )}
      {teamJobModalEnabled && (
        <TeamJobModal
          teamId={tokenId}
          jobTableContract={jobTableContract}
          setEnabled={setTeamJobModalEnabled}
          refreshJobs={() => router.reload()}
        />
      )}
      {teamListingModalEnabled && (
        <TeamMarketplaceListingModal
          teamId={tokenId}
          marketplaceTableContract={marketplaceTableContract}
          setEnabled={setTeamListingModalEnabled}
          refreshListings={() => router.reload()}
        />
      )}

      <ProfileShell
        name={nft.metadata.name}
        about={nft.metadata.description}
        image={nft.metadata.image}
        onEditImage={canEditProfile ? () => setTeamMetadataModalEnabled(true) : undefined}
        artwork="/assets/home-print/map-lines.webp"
        facts={facts}
        links={headerLinks}
      >
        {/* Once it has ended, the header button and the section below say so instead. */}
        {isActive && canExtend && expiresAt && (
          <TeamRenewalNotice tokenId={String(tokenId)} expiresAt={Number(expiresAt)} />
        )}
        {isActive && (canEditPosts || isOwner) && (
          <ProfileSection title="Manage your team">
            <div
              id="entity-actions-container"
              className={`${profile.panel} ${profile.panelPadded} flex flex-col sm:flex-row gap-3`}
            >
              <Action
                title="Fund"
                description="Launch a mission to raise funds."
                icon={<BanknotesIcon height={24} width={24} className="text-white" />}
                onClick={() => router.push('/launch?status=create')}
              />
              <Action
                title="Hire"
                description="List job openings or contracts to a global talent pool."
                icon={<ClipboardDocumentListIcon height={24} width={24} className="text-white" />}
                onClick={() => setTeamJobModalEnabled(true)}
              />
              <Action
                title="Sell"
                description="List products, services, or ticketed events for sale."
                icon={<BuildingStorefrontIcon height={24} width={24} className="text-white" />}
                onClick={() => setTeamListingModalEnabled(true)}
              />
            </div>
          </ProfileSection>
        )}

        {isActive && !canEditPosts && roles.length > 0 && (
          <ProfileSection id="team-jobs" title="Open roles">
            <RoleList roles={roles} />
          </ProfileSection>
        )}
        {isActive && canEditPosts && (jobs || []).length > 0 && (
          <ProfileSection id="team-jobs">
            <div className={profile.panel}>
              <TeamJobs
                teamId={tokenId}
                jobTableContract={jobTableContract}
                isManager
                isCitizen={citizen}
                hasFullAccess={hasFullAccess}
                jobs={jobs}
                onRefresh={refreshJobs}
              />
            </div>
          </ProfileSection>
        )}

        {isActive && !canEditPosts && itemsForSale.length > 0 && (
          <ProfileSection id="team-marketplace" title="For sale">
            <div className={marketplace.items}>
              {itemsForSale.map((listing) => (
                <ListingCard
                  key={listing.id}
                  listing={{ ...listing, teamName: nft.metadata.name }}
                  isCitizen={!!citizen}
                  showSeller={false}
                  heading="h3"
                />
              ))}
            </div>
          </ProfileSection>
        )}
        {isActive && canEditPosts && (
          <ProfileSection>
            <div className={profile.panel}>
              <TeamMarketplace
                selectedChain={selectedChain}
                marketplaceTableContract={marketplaceTableContract}
                teamContract={teamContract}
                isManager
                teamId={tokenId}
                isCitizen={citizen}
                listings={listings}
                onRefresh={refreshListings}
              />
            </div>
          </ProfileSection>
        )}

        {canSeeMembers && (
          <TeamMissions
            isManager={isManager}
            teamId={tokenId}
            missionTableContract={missionTableContract}
            jbControllerContract={jbControllerContract}
            missions={missions}
          />
        )}

        {canSeeMembers && hats?.[0]?.id && (
          <ProfileSection
            id="team-members"
            title="Meet the team"
            action={
              canManageMembers && (
                <TeamManageMembers
                  account={account}
                  hats={hats}
                  hatsContract={hatsContract}
                  teamContract={teamContract}
                  teamId={tokenId}
                  selectedChain={selectedChain}
                  multisigAddress={nft.owner}
                  adminHatId={adminHatId}
                  managerHatId={managerHatId}
                  isSuperManager={isSuperManager}
                />
              )
            }
          >
            <TeamMembers
              hats={hats}
              hatsContract={hatsContract}
              citizenContract={citizenContract}
              managerHatId={managerHatId}
            />
          </ProfileSection>
        )}

        {isActive && isManager && EB_TEAM_ID && String(tokenId) === String(EB_TEAM_ID) && (
          <ProfileSection>
            <EBRewards isManager={isManager} teamId={tokenId} />
          </ProfileSection>
        )}

        {/* Only people who can act on it are told the subscription ended. */}
        {!isActive && (canEditPosts || isOwner) && (
          <ProfileSection title={isDeleted ? 'Profile deleted' : 'Subscription expired'}>
            <p>
              {isDeleted
                ? 'This profile has been deleted. Submit new data as the owner or an admin to bring it back.'
                : "Visitors can't see your roles, items or members until the subscription is renewed."}
            </p>
          </ProfileSection>
        )}

        {((subIsValid && canViewContent) || (!isActive && (canEditPosts || isOwner))) &&
          nft.owner && (
            <ProfileSection title="Treasury">
              <div className={profile.panel}>
                <TeamTreasury
                  isSigner={isSigner}
                  safeData={safeData}
                  multisigAddress={nft.owner}
                  safeOwners={resolvedSafeOwners}
                  hideHeader
                />
              </div>
            </ProfileSection>
          )}

        {isActive && !canViewContent && (
          <section className={`${profile.section} ${profile.closing}`}>
            <h2 className={home.title}>Meet the people behind {nft.metadata.name}.</h2>
            <p>
              Citizens can see every team&apos;s members, missions and treasury. They also apply for
              roles here and pay less in the marketplace.
            </p>
            <div data-cta-location="team_profile">
              <CitizenButton href="/join">Become a Citizen</CitizenButton>
            </div>
          </section>
        )}
      </ProfileShell>

      <NoticeFooter isFullwidth />
    </>
  )
}

export default function TeamDetailPage(props: any) {
  return <TeamDetailPageContent {...props} />
}

export const getServerSideProps: GetServerSideProps = async ({ params, query }) => {
  const tokenIdOrName: any = params?.tokenIdOrName

  const chain = DEFAULT_CHAIN_V5

  // Resolve the URL segment to a numeric token id. For numeric segments we
  // can skip the (expensive) full-team lookup entirely. For pretty-link
  // segments we hit a cached resolver so a single Tableland blip doesn't
  // 404 every team page at once.
  let tokenId: string | number | null = null
  if (typeof tokenIdOrName === 'string' && /^\d+$/.test(tokenIdOrName)) {
    tokenId = BigInt(tokenIdOrName).toString()
  } else if (typeof tokenIdOrName === 'string') {
    try {
      tokenId = await resolveTeamIdFromPrettyLink(chain, tokenIdOrName)
    } catch (error) {
      console.error('Failed to resolve team pretty link:', error)
      tokenId = null
    }
  }

  if (tokenId === undefined || tokenId === null) {
    return { notFound: true }
  }

  let nft: Awaited<
    ReturnType<typeof import('@/lib/team/teamDataService').fetchTeamWithOwner>
  > | null = null
  const { fetchTeamWithOwner } = await import('@/lib/team/teamDataService')
  nft = await fetchTeamWithOwner(chain, tokenId)

  if (!nft || BLOCKED_TEAMS.has(Number(nft.metadata.id))) {
    return { notFound: true }
  }

  const [activity, safeOwners] = await Promise.all([
    fetchTeamActivity(chain, Number(tokenId)),
    loadSafeOwners(tokenId, nft.owner),
  ])

  // Shared links used to be `/team/x?job=1`. Roles and items now have their own pages.
  const jobId = Number(query?.job)
  if (query?.job && activity.jobIds.includes(jobId)) {
    return { redirect: { destination: getJobHref({ id: jobId }), permanent: false } }
  }
  const listingId = Number(query?.listing)
  if (query?.listing && activity.listingIds.includes(listingId)) {
    return { redirect: { destination: getListingHref({ id: listingId }), permanent: false } }
  }

  return {
    props: {
      nft: {
        ...nft,
        id: tokenId,
        metadata: {
          ...nft.metadata,
          id: tokenId,
        },
      },
      tokenId,
      safeOwners,
      initialRoles: activity.roles,
      initialListings: activity.listings,
    },
  }
}

/**
 * Best-effort: if the address isn't a Safe yet, or the RPC is degraded, the page
 * renders with an empty signer list rather than failing the whole route.
 */
async function loadSafeOwners(tokenId: string | number, owner?: string): Promise<string[]> {
  if (!owner) return []
  try {
    return await readSafeOwners(DEFAULT_CHAIN_V5, owner)
  } catch (error) {
    console.error(
      `Failed to load Safe owners for team ${tokenId} (${owner}):`,
      (error as Error)?.message || error
    )
    return []
  }
}
