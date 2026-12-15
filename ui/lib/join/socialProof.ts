/**
 * Social proof shared by /join and /citizenship: featured Citizens and Teams,
 * testimonial photos, and the expiry filter that keeps lapsed members out.
 * Server-side only (getStaticProps).
 */
import {
  CITIZEN_ADDRESSES,
  CITIZEN_TABLE_NAMES,
  TEAM_ADDRESSES,
  TEAM_TABLE_NAMES,
} from 'const/config'
import { TESTIMONIAL_CITIZEN_IDS, testimonials as testimonialsContent } from 'const/joinPageContent'
import type { TestimonialWithPhoto } from 'const/joinPageContent'
import {
  BLOCKED_CITIZENS,
  BLOCKED_TEAMS,
  FEATURED_CITIZEN_ROLES,
  FEATURED_CITIZENS,
  FEATURED_TEAMS,
} from 'const/whitelist'
import { getContract, NFT, readContract } from 'thirdweb'
import { citizenRowToNFT, teamRowToNFT } from '@/lib/tableland/convertRow'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { unexpiredDirectory } from './unexpired'

// totalSupply includes expired passports. Never substitute a directory length.
export async function readIssuedCounts(chain: any) {
  const slug = getChainSlug(chain)
  async function supply(address: string) {
    if (!address) return null
    try {
      const count = Number(
        await readContract({
          contract: getContract({ client: serverClient, address, chain }),
          method: 'function totalSupply() view returns (uint256)',
          params: [],
        })
      )
      return Number.isSafeInteger(count) && count >= 0 ? count : null
    } catch (error) {
      console.error('Error reading passport supply:', error)
      return null
    }
  }
  const [citizenCount, teamCount] = await Promise.all([
    supply(CITIZEN_ADDRESSES[slug]),
    supply(TEAM_ADDRESSES[slug]),
  ])
  return { citizenCount, teamCount }
}

// Validate NFT expirations server-side via Multicall3: one eth_call per ~200
// NFTs instead of one RPC request per NFT, which the RPC provider rate-limits.
// (The previous implementation used Array.filter(async ...) which returns
// truthy promises — it filtered nothing while still firing one RPC per NFT.)
const MULTICALL3_ADDRESS = '0xcA11bde05977b3631167028862bE2a173976CA11'

export async function filterUnexpiredNFTs(
  nfts: NFT[],
  kind: 'citizen' | 'team',
  chain: any,
  now: number
) {
  const slug = getChainSlug(chain)
  const target = kind === 'team' ? TEAM_ADDRESSES[slug] : CITIZEN_ADDRESSES[slug]
  const blocked = kind === 'team' ? BLOCKED_TEAMS : BLOCKED_CITIZENS
  if (!target || !Array.isArray(nfts)) return { valid: [], count: null }
  const { ethers } = await import('ethers')
  const iface = new ethers.utils.Interface([
    'function expiresAt(uint256 tokenId) view returns (uint256)',
  ])
  const multicall = getContract({
    client: serverClient,
    address: MULTICALL3_ADDRESS,
    chain,
  })

  return unexpiredDirectory(nfts, blocked, now, (ids) =>
    readContract({
      contract: multicall,
      method:
        'function aggregate3((address target, bool allowFailure, bytes callData)[] calls) payable returns ((bool success, bytes returnData)[] returnData)',
      params: [
        ids.map((id) => ({
          target,
          allowFailure: true,
          callData: iface.encodeFunctionData('expiresAt', [id]) as `0x${string}`,
        })),
      ],
    })
  )
}

// Strips a citizen NFT down to what the /join featured-citizens marquee
// renders, and attaches the marketing tagline from FEATURED_CITIZEN_ROLES
// (not on-chain data, so it's maintained in const/whitelist.ts).
export function toFeaturedCitizen(nft: any) {
  const id = nft.id ?? nft.metadata?.id ?? ''
  return {
    id,
    name: nft.metadata?.name ?? '',
    image: nft.metadata?.image ?? '',
    role: FEATURED_CITIZEN_ROLES[Number(id)] ?? '',
  }
}

// Strips a team NFT down to what the /join featured-teams marquee renders.
export function toFeaturedTeam(nft: any) {
  return {
    id: nft.id ?? nft.metadata?.id ?? '',
    name: nft.metadata?.name ?? '',
    image: nft.metadata?.image ?? '',
  }
}

// Loosely normalize a name for matching testimonial authors against on-chain
// citizen records — strips quoted nicknames (e.g. "Andrew 'Titan' Parris")
// and collapses whitespace so first-name-only testimonials still match.
function normalizeName(name: string) {
  return name
    .toLowerCase()
    .replace(/["'][^"']*["']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Best-effort match of a testimonial author to their citizen profile photo.
// Checks the explicit TESTIMONIAL_CITIZEN_IDS override first (for cases where
// the on-chain display name doesn't resemble the testimonial name), then
// falls back to a fuzzy name match. Falls back to no image (component renders
// an initials avatar) when neither finds a match — logged so it's visible in
// build output.
export function matchCitizenPhotoByName(name: string, citizens: any[]): string | null {
  const overrideId = TESTIMONIAL_CITIZEN_IDS[name]
  if (overrideId !== undefined) {
    const overrideMatch = citizens.find(
      (nft: any) => Number(nft.id ?? nft.metadata?.id) === overrideId
    )
    if (overrideMatch) return overrideMatch.metadata?.image || null
  }

  const needle = normalizeName(name)
  const matches = citizens.filter((nft: any) => {
    const rowName = normalizeName(nft.metadata?.name ?? '')
    return rowName && (rowName.includes(needle) || needle.includes(rowName))
  })
  if (!matches.length) {
    console.warn(
      `[join] No citizen match found for testimonial name "${name}" — using fallback avatar.`
    )
    return null
  }
  if (matches.length > 1) {
    console.warn(
      `[join] Multiple citizen matches for testimonial name "${name}" — using the first match.`
    )
  }
  // getStaticProps props must be JSON-serializable — undefined isn't allowed,
  // so an unset image on the citizen record falls back to null, not undefined.
  return matches[0].metadata?.image || null
}

export type JoinSocialProof = {
  featuredCitizens: ReturnType<typeof toFeaturedCitizen>[]
  featuredTeams: ReturnType<typeof toFeaturedTeam>[]
  activeCitizenCount: number | null
  activeTeamCount: number | null
  testimonials: TestimonialWithPhoto[]
}

/**
 * Loads the featured Citizens and Teams (only unexpired members), the active
 * Team count, and matches
 * testimonial photos. Never throws: on any failure it returns the testimonials
 * without photos and empty featured lists, which the marquees hide.
 */
export async function loadJoinSocialProof(chain: any): Promise<JoinSocialProof> {
  const chainSlug = getChainSlug(chain)
  const now = Math.floor(Date.now() / 1000)
  try {
    const citizenTable = CITIZEN_TABLE_NAMES[chainSlug]
    const teamTable = TEAM_TABLE_NAMES[chainSlug]
    const [citizenRows, teamRows]: any[] = await Promise.all([
      citizenTable ? queryTable(chain, `SELECT * FROM ${citizenTable}`) : [],
      teamTable ? queryTable(chain, `SELECT * FROM ${teamTable}`) : [],
    ])

    const citizens: NFT[] = (citizenRows || []).map((row: any) => citizenRowToNFT(row))
    const teams: NFT[] = (teamRows || []).map((row: any) => teamRowToNFT(row))
    const [citizenDirectory, teamDirectory] = await Promise.all([
      filterUnexpiredNFTs(citizens, 'citizen', chain, now),
      filterUnexpiredNFTs(teams, 'team', chain, now),
    ])
    const validCitizens = citizenDirectory.valid
    const validTeams = teamDirectory.valid

    const byId = (list: any[], id: number) =>
      list.find((nft: any) => Number(nft.id ?? nft.metadata?.id) === Number(id))

    return {
      featuredCitizens: FEATURED_CITIZENS.map((id: number) => byId(validCitizens, id))
        .filter(Boolean)
        .map(toFeaturedCitizen),
      featuredTeams: FEATURED_TEAMS.map((id: number) => byId(validTeams, id))
        .filter(Boolean)
        .map(toFeaturedTeam),
      activeCitizenCount: citizenTable && citizenRows ? citizenDirectory.count : null,
      activeTeamCount: teamTable && teamRows ? teamDirectory.count : null,
      testimonials: testimonialsContent.map((testimonial) => ({
        ...testimonial,
        image: matchCitizenPhotoByName(testimonial.name, validCitizens),
      })),
    }
  } catch (error) {
    console.error('Error loading join social proof:', error)
    return {
      featuredCitizens: [],
      featuredTeams: [],
      activeCitizenCount: null,
      activeTeamCount: null,
      testimonials: testimonialsContent.map((t) => ({ ...t, image: null })),
    }
  }
}
