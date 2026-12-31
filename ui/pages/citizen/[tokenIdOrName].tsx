// Citizen Profile
import {
  Cog6ToothIcon,
  DocumentDuplicateIcon,
  GlobeAltIcon,
  MapPinIcon,
  PencilIcon,
} from '@heroicons/react/24/outline'
import CitizenABI from 'const/abis/Citizen.json'
import JobsABI from 'const/abis/JobBoardTable.json'
import TeamABI from 'const/abis/Team.json'
import {
  CITIZEN_ADDRESSES,
  CITIZEN_TABLE_NAMES,
  DEFAULT_CHAIN_V5,
  JOBS_TABLE_ADDRESSES,
  TEAM_ADDRESSES,
} from 'const/config'
import { BLOCKED_CITIZENS } from 'const/whitelist'
import { GetServerSideProps } from 'next'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { readContract } from 'thirdweb'
import CitizenContext from '@/lib/citizen/citizen-context'
import { citizenIdFromPath } from '@/lib/citizen/citizenLinks'
import { fetchCitizenTeams, type CitizenTeam } from '@/lib/citizen/citizenTeams'
import {
  isOffchainCitizen,
  useOwnPrivateProfile,
  withOwnProfile,
} from '@/lib/citizen/privateProfile/client'
import { useCitizenData } from '@/lib/citizen/useCitizenData'
import { useRenewalAlertDays } from '@/lib/citizen/useRenewalAlertDays'
import { isListed } from '@/lib/citizen/visibility'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { useReopenRenewalAfterOnramp } from '@/lib/subscription/renewalOnrampResume'
import { citizenRowToNFT } from '@/lib/tableland/convertRow'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useNativeBalance } from '@/lib/thirdweb/hooks/useNativeBalance'
import { useTotalMooneyBalance } from '@/lib/tokens/hooks/useTotalMooneyBalance'
import { useTotalVP } from '@/lib/tokens/hooks/useTotalVP'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { DiscordIcon, InstagramIcon, LinkedinIcon, TwitterIcon } from '@/components/assets'
import DirectoryImage from '@/components/directory/DirectoryImage'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import profile from '@/components/profile/Profile.module.css'
import ProfileLink from '@/components/profile/ProfileLink'
import ProfileSection from '@/components/profile/ProfileSection'
import ProfileShell from '@/components/profile/ProfileShell'
import records from '@/components/profile/Records.module.css'
import CitizenActions from '@/components/subscription/CitizenActions'
import CitizenContributions from '@/components/subscription/CitizenContributions'
import CitizenProjects from '@/components/subscription/CitizenProjects'
import { CitizenRenewalStatusView } from '@/components/subscription/CitizenRenewalStatus'
import GuestActions from '@/components/subscription/GuestActions'
import LatestJobs from '@/components/subscription/LatestJobs'
import LatestListings from '@/components/subscription/LatestListings'
import { SubscriptionModal } from '@/components/subscription/SubscriptionModal'

type CitizenDetailPageProps = { nft: any; tokenId: string | number; teams: CitizenTeam[] }

/** A whole number, or a dash while it isn't known. */
const wholeNumber = (value: number | undefined) =>
  value === undefined ? '–' : Math.round(value).toLocaleString('en-US')

function CitizenDetailPageContent({ nft: publicNft, tokenId, teams }: CitizenDetailPageProps) {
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

  const jobTableContract = useContract({
    chain: selectedChain,
    address: JOBS_TABLE_ADDRESSES[chainSlug],
    abi: JobsABI as any,
  })

  const { socials, location, discordLink, isDeleted, subIsValid, incompleteProfile } =
    useCitizenData(nft, citizenContract)

  const isOwner = Boolean(address) && address?.toLowerCase() === nft?.owner?.toLowerCase()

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

  const mooney = useTotalMooneyBalance(isGuest ? address : nft?.owner)
  const mooneyBalance = mooney.isKnown ? mooney.balance : undefined

  const { walletVP: votingPower } = useTotalVP(nft?.owner)

  // Subscription Data
  const [expiresAt, setExpiresAt] = useState<any>()
  useEffect(() => {
    async function checkExpiration() {
      try {
        const expiresAt = await readContract({
          contract: citizenContract,
          method: 'expiresAt' as string,
          params: [nft?.metadata?.id || ''],
        })
        setExpiresAt(expiresAt)
      } catch (error) {
        console.error('Failed to read membership end date:', error)
      }
    }
    if (citizenContract && nft?.metadata?.id && !isGuest) checkExpiration()
  }, [citizenContract, nft?.metadata?.id, isGuest])

  const renewalAlertDays = useRenewalAlertDays(
    isOwner ? nft?.metadata?.id : undefined,
    expiresAt === undefined ? undefined : Number(expiresAt)
  )

  useChainDefault()

  // Undefined until each has loaded.
  const [hasProjects, setHasProjects] = useState<boolean>()
  const [hasContributions, setHasContributions] = useState<boolean>()
  const onProjects = useCallback((has: boolean) => setHasProjects(has), [])
  const onContributions = useCallback((has: boolean) => setHasContributions(has), [])
  const isWorkLoading = hasProjects === undefined || hasContributions === undefined

  const name = nft.metadata.name || 'Deleted profile'
  // Page titles are read by analytics, so the head never gets a hidden name.
  const publicName = publicNft.metadata.name || 'Deleted profile'
  const isActive = subIsValid && !isDeleted && !isGuest
  const seesMemberDetails = Boolean(citizen) || isOwner
  const walletShown = isGuest ? address : citizen ? nft.owner : undefined

  const copyWallet = async () => {
    try {
      await navigator.clipboard.writeText(walletShown)
      toast.success('Address copied.')
    } catch {
      toast.error('Couldn’t copy the address.')
    }
  }

  return (
    <>
      {/* Pass the raw `ipfs://` URI through: Head routes it to the dedicated
          Pinata gateway that actually serves MoonDAO's pins. Building an
          ipfs.io URL here made Head treat it as an already-resolved https URL
          and leave it alone, and ipfs.io 504s on MoonDAO CIDs — so every link
          preview (including the new-citizen Discord announcement) came
          through with no portrait. */}
      <Head
        title={publicName}
        description={
          publicNft.metadata.description ||
          `${publicName} is a Citizen of the Space Acceleration Network.`
        }
        image={publicNft?.metadata?.image}
        // Deleted profiles, and people who opted out of being listed.
        robots={!isGuest && isListed(publicNft) ? undefined : 'noindex, follow'}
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

      <ProfileShell
        name={name}
        about={nft.metadata.description}
        image={nft?.metadata?.image}
        artwork="/assets/home-print/rainbow-dusk.webp"
        links={
          <>
            {socials.website && (
              <ProfileLink href={socials.website} label="Website" icon={<GlobeAltIcon />} />
            )}
            {socials.twitter && <ProfileLink {...socials.twitter} icon={<TwitterIcon />} />}
            {socials.linkedin && <ProfileLink {...socials.linkedin} icon={<LinkedinIcon />} />}
            {socials.instagram && <ProfileLink {...socials.instagram} icon={<InstagramIcon />} />}
            {discordLink && (
              <ProfileLink href={discordLink} label="Discord" icon={<DiscordIcon />} />
            )}
            {location && citizen && (
              <Link href="/network?tab=map" className={profile.chip}>
                <MapPinIcon />
                {location}
              </Link>
            )}
            {walletShown && (
              <button
                type="button"
                className={profile.chip}
                onClick={copyWallet}
                aria-label={`Copy wallet address ${walletShown}`}
              >
                <DocumentDuplicateIcon />
                {`${walletShown.slice(0, 6)}…${walletShown.slice(-4)}`}
              </button>
            )}
            {isOwner && subIsValid && (
              <Link href="/citizen/edit?from=profile" className={profile.chip}>
                <PencilIcon />
                Edit profile
              </Link>
            )}
            {/* Private data stays within its owner's reach after citizenship ends. */}
            {isOwner && (subIsValid || isOffchainCitizen(publicNft)) && (
              <Link href="/citizen/settings?from=profile" className={profile.chip}>
                <Cog6ToothIcon />
                Settings
              </Link>
            )}
            {isOwner && subIsValid && !isDeleted && expiresAt !== undefined && (
              <CitizenRenewalStatusView
                expiresAt={Number(expiresAt)}
                // Stay calm until the lookup says otherwise.
                alertDays={renewalAlertDays ?? 0}
                onRenew={() => setSubModalEnabled(true)}
              />
            )}
          </>
        }
      >
        {isGuest && (
          <GuestActions
            address={address}
            nativeBalance={nativeBalance}
            citizenContract={citizenContract}
          />
        )}

        {!isGuest && !isActive && (
          <section className={`${profile.section} ${profile.closing}`}>
            <h2 className={home.title}>
              {isDeleted ? 'This profile was deleted.' : 'This citizenship has ended.'}
            </h2>
            <p>
              {isDeleted
                ? isOwner
                  ? 'You deleted your profile data. You’re still a Citizen, and you can fill it in again any time.'
                  : 'Its owner removed what was here.'
                : isOwner
                ? 'Extend it to restore your profile and the rest of your Citizen benefits.'
                : 'The profile comes back if its owner renews.'}
            </p>
            {isOwner && isDeleted && (
              <CitizenButton href="/citizen/edit?from=profile">Fill in your profile</CitizenButton>
            )}
            {isOwner && !isDeleted && (
              <button
                type="button"
                className={home.button}
                onClick={() => setSubModalEnabled(true)}
              >
                Extend citizenship
              </button>
            )}
            {!isOwner && (
              <CitizenButton href="/network?tab=citizens" variant="link">
                Meet other Citizens
              </CitizenButton>
            )}
          </section>
        )}

        {isActive && (
          <>
            {isOwner && (
              <CitizenActions
                nft={nft}
                address={address || ''}
                incompleteProfile={incompleteProfile}
                isTeamMember={teams.length > 0}
                mooneyBalance={mooneyBalance}
                vmooneyBalance={votingPower}
              />
            )}

            {seesMemberDetails && (
              <ProfileSection
                title="Governance"
                action={
                  isOwner && (
                    <span className="flex flex-wrap gap-x-6">
                      <CitizenButton href="/get-mooney" variant="link">
                        Get MOONEY
                      </CitizenButton>
                      <CitizenButton href="/lock" variant="link">
                        Get voting power
                      </CitizenButton>
                    </span>
                  )
                }
              >
                <dl className={records.figures}>
                  <div>
                    <dt>MOONEY, the governance token</dt>
                    <dd>{wholeNumber(mooneyBalance)}</dd>
                  </div>
                  <div>
                    <dt>Voting power, from locked MOONEY</dt>
                    <dd>{wholeNumber(votingPower)}</dd>
                  </div>
                  <div>
                    <dt>Proposals voted on</dt>
                    <dd>{wholeNumber(votesCount)}</dd>
                  </div>
                </dl>
              </ProfileSection>
            )}

            {seesMemberDetails && teams.length > 0 && (
              <ProfileSection title="Teams">
                <ul className={records.tiles}>
                  {teams.map((team) => (
                    <li key={team.id}>
                      <Link
                        href={`/team/${team.id}`}
                        className={`${records.tile} ${records.tileCentered}`}
                      >
                        <span className={records.tilePicture}>
                          <DirectoryImage src={team.image} name={team.name} sizes="56px" />
                        </span>
                        <span className={records.tileTitle}>{team.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </ProfileSection>
            )}

            {nft.owner && (
              <>
                <CitizenProjects ownerAddress={nft.owner} onSettled={onProjects} />
                <CitizenContributions
                  ownerAddress={nft.owner}
                  isOwner={isOwner}
                  onSettled={onContributions}
                />
                {/* One placeholder for both, so neither promises something that isn't there. */}
                {!hasProjects && !hasContributions && (
                  <section className={profile.section}>
                    {isWorkLoading ? (
                      <div role="status" aria-label="Loading projects and contributions">
                        <div className={records.waiting} />
                        <div className={records.waiting} />
                      </div>
                    ) : (
                      <p className={records.meta}>No projects or contributions to show yet.</p>
                    )}
                  </section>
                )}
              </>
            )}

            {isOwner && (
              <>
                <LatestListings teamContract={teamContract} />
                <LatestJobs teamContract={teamContract} jobTableContract={jobTableContract} />
              </>
            )}

            {!seesMemberDetails && (
              <section className={`${profile.section} ${profile.closing}`}>
                <h2 className={home.title}>Get to know the network.</h2>
                <p>
                  Citizens can see where other members are based, which teams they belong to and how
                  they take part in governance. They also apply for jobs here and pay less in the
                  marketplace.
                </p>
                <div data-cta-location="citizen_profile">
                  <CitizenButton href="/join">Become a Citizen</CitizenButton>
                </div>
              </section>
            )}
          </>
        )}
      </ProfileShell>

      <NoticeFooter isFullwidth citizenNotice={isGuest} />
    </>
  )
}

export default function CitizenDetailPage(props: CitizenDetailPageProps) {
  return <CitizenDetailPageContent {...props} />
}

export const getServerSideProps: GetServerSideProps = async ({ params }) => {
  const tokenIdOrName = params?.tokenIdOrName

  if (tokenIdOrName === 'guest') {
    const nft = {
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
    return { props: { nft, tokenId: 'guest', teams: [] } }
  }

  // Pretty links end in the token id, so there is no need to scan the table.
  const tokenId = citizenIdFromPath(tokenIdOrName)
  if (tokenId === null || BLOCKED_CITIZENS.has(tokenId)) return { notFound: true }

  const chain = DEFAULT_CHAIN_V5
  const statement = `SELECT * FROM ${
    CITIZEN_TABLE_NAMES[getChainSlug(chain)]
  } WHERE id = ${tokenId} LIMIT 1`
  const { mergePrivateProfiles } = await import('@/lib/citizen/privateProfile/read')
  const rows = await mergePrivateProfiles(((await queryTable(chain, statement)) ?? []) as any[])
  const citizen = rows?.[0]
  if (!citizen) return { notFound: true }

  // The id is what identifies a Citizen. After a rename, links with the old
  // name lead to the profile instead of breaking.
  const isPlainId = /^\d+$/.test(String(tokenIdOrName))
  if (
    !isPlainId &&
    generatePrettyLinkWithId(citizen.name, citizen.id) !== String(tokenIdOrName).toLowerCase()
  ) {
    return { redirect: { destination: `/citizen/${tokenId}`, permanent: false } }
  }

  const nft = citizenRowToNFT(citizen)
  const teams = nft.owner ? await fetchCitizenTeams(chain, nft.owner) : []

  return { props: { nft, tokenId, teams } }
}
