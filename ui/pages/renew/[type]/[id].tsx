import CitizenABI from 'const/abis/Citizen.json'
import TeamABI from 'const/abis/Team.json'
import { CITIZEN_ADDRESSES, DEFAULT_CHAIN_V5, TEAM_ADDRESSES } from 'const/config'
import type { GetServerSideProps } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { readPublicYearlyUsd } from '@/lib/subscription/readPublicYearUsd'
import { useReopenRenewalAfterOnramp } from '@/lib/subscription/renewalOnrampResume'
import {
  daysUntil,
  expiryPhrase,
  formatRenewalDate,
  parseMembershipKind,
  parseTokenId,
  trimEth,
} from '@/lib/subscription/renewalPipeline'
import type { RenewalPageData } from '@/lib/subscription/renewalPipelineRead'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useActiveAccount } from '@/lib/wallet/hooks'
import Head from '@/components/layout/Head'
import IPFSRenderer from '@/components/layout/IPFSRenderer'
import { SubscriptionModal } from '@/components/subscription/SubscriptionModal'

type Price = { eth: number; usd: number } | null

type RenewPageProps = {
  membership: RenewalPageData | null
  price: Price
  nowSec: number
}

const KEEPS = {
  team: [
    'Your Team profile in the Space Acceleration Network',
    'Job posts on the MoonDAO job board',
    'Marketplace listings that Citizens can buy',
  ],
  citizen: [
    'Your Citizen dashboard and profile',
    'Rewards for the work you contribute',
    'Citizen pricing in the marketplace',
    'Applying to roles on the job board',
  ],
}

export default function RenewPage({ membership, price, nowSec }: RenewPageProps) {
  if (!membership) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#010208] px-6 text-center text-white">
        <Head
          title="Extend your membership"
          description="Extend a MoonDAO membership for another year."
          robots="noindex, nofollow"
        />
        <h1 className="font-heading text-3xl font-semibold">We couldn’t load this membership</h1>
        <p className="text-white/80">Nothing was charged. Refresh the page to try again.</p>
      </div>
    )
  }
  return <Renewal membership={membership} price={price} nowSec={nowSec} />
}

function Renewal({ membership, price, nowSec }: RenewPageProps & { membership: RenewalPageData }) {
  useChainDefault()
  const { kind, tokenId, name, image, owner, expiresAt, free, facts } = membership
  const isTeam = kind === 'team'
  const { authenticated, login } = usePrivyAccount()
  const address = useActiveAccount()?.address
  const [open, setOpen] = useState(false)

  const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)
  const contract = useContract({
    address: isTeam ? TEAM_ADDRESSES[chainSlug] : CITIZEN_ADDRESSES[chainSlug],
    chain: DEFAULT_CHAIN_V5,
    abi: (isTeam ? TeamABI : CitizenABI) as any,
  })

  const isOwner = Boolean(address && address.toLowerCase() === owner.toLowerCase())
  // A Team can be extended by any wallet. Citizen pricing depends on the
  // owner's wallet, so a Citizen extends from their own.
  const canExtend = Boolean(address) && (isTeam || isOwner)
  useReopenRenewalAfterOnramp({ type: kind, tokenId, enabled: canExtend }, () => setOpen(true))

  const daysLeft = daysUntil(expiresAt, nowSec)
  const expired = daysLeft <= 0
  const displayName = name ?? (isTeam ? `Team #${tokenId}` : `Citizen #${tokenId}`)
  const noun = isTeam ? 'Team membership' : 'Citizenship'
  const title = expired ? `Welcome back, ${displayName}` : `Another year with ${displayName}`

  return (
    <div className="min-h-screen bg-[#010208] text-white">
      <Head
        title={`Extend ${displayName}`}
        description={`Extend this MoonDAO ${noun} for another year.`}
        robots="noindex, nofollow"
      />
      <section className="relative overflow-hidden" data-cta-location="renew_page">
        <Image
          src="/assets/home-print/earthrise.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#010208]/60 via-[#010208]/70 to-[#010208]" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-6 pb-20 pt-32 lg:grid-cols-[1.2fr_1fr] lg:items-start">
          <div>
            {image && (
              <div className="mb-6 h-28 w-28 overflow-hidden rounded-2xl border border-white/20 bg-white/5">
                <IPFSRenderer
                  src={image}
                  alt={displayName}
                  width={224}
                  height={224}
                  className="h-full w-full object-cover"
                />
              </div>
            )}
            <h1 className="max-w-2xl break-words font-heading text-4xl font-semibold leading-tight md:text-5xl">
              {title}
            </h1>
            <p className="mt-4 text-lg text-white/80" data-testid="renew-status">
              {expiresAt > 0
                ? `This ${noun} ${expiryPhrase(daysLeft)}, on ${formatRenewalDate(expiresAt)}.`
                : `This ${noun} isn’t active right now.`}
            </p>

            {facts.length > 0 && (
              <dl className="mt-10 flex flex-wrap gap-x-12 gap-y-6" data-testid="renew-facts">
                {facts.map(({ figure, label }) => (
                  <div key={label} className="flex flex-col-reverse">
                    <dt className="text-sm text-white/70">{label}</dt>
                    <dd className="font-heading text-5xl font-semibold text-moon-gold">
                      {figure.toLocaleString('en-US')}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <div className="border-2 border-[#f6f3ff] bg-[#070b34]/95 p-6 md:p-8">
            <h2 className="font-heading text-2xl font-semibold">
              {expired ? 'What comes back' : 'What stays on'}
            </h2>
            <ul className="mt-5 space-y-3">
              {KEEPS[kind].map((item) => (
                <li key={item} className="flex gap-3 text-white/85">
                  <span aria-hidden="true" className="text-moon-gold">
                    ✓
                  </span>
                  {item}
                </li>
              ))}
            </ul>

            {free ? (
              <p className="mt-7 font-heading text-3xl font-semibold">Free for you</p>
            ) : (
              price && (
                <p className="mt-7">
                  <span className="font-heading text-3xl font-semibold">
                    About ${price.usd.toLocaleString('en-US')}
                  </span>{' '}
                  <span className="text-white/70">a year ({trimEth(price.eth)} ETH)</span>
                </p>
              )
            )}

            {!authenticated ? (
              <button
                type="button"
                data-testid="renew-sign-in"
                onClick={() => login()}
                className="mt-5 w-full rounded-full bg-white px-6 py-3.5 font-semibold text-[#070b34] hover:bg-slate-200"
              >
                Sign in to extend
              </button>
            ) : !address ? (
              <p role="status" data-testid="renew-connecting" className="mt-5 text-white/85">
                Connecting your wallet… If this takes long, refresh the page or sign out and back
                in.
              </p>
            ) : canExtend ? (
              <button
                type="button"
                data-testid="renew-extend"
                onClick={() => setOpen(true)}
                className="mt-5 w-full rounded-full bg-white px-6 py-3.5 font-semibold text-[#070b34] hover:bg-slate-200"
              >
                {isTeam ? 'Extend Team' : 'Extend Citizenship'}
              </button>
            ) : (
              <p
                data-testid="renew-wrong-wallet"
                className="mt-5 border border-amber-300/50 bg-amber-400/10 p-4 text-sm text-amber-100"
              >
                You’re using a different wallet. Switch to, or sign in with, the one that holds this
                Citizenship ({owner.slice(0, 6)}…{owner.slice(-4)}) to extend it.
              </p>
            )}
            <p className="mt-4 text-sm leading-relaxed text-white/65">
              {expired
                ? 'A new year starts the day you extend.'
                : 'The new year is added to the time you have left.'}{' '}
              You pay once and it never renews by itself.
              {isTeam && ' Anyone on your team can pay, with no Safe approval needed.'}
            </p>
            <p className="mt-4 text-sm text-white/65">
              Questions?{' '}
              <Link href="mailto:info@moondao.com" className="underline hover:text-white">
                info@moondao.com
              </Link>
            </p>
          </div>
        </div>
      </section>

      {open && (
        <SubscriptionModal
          selectedChain={DEFAULT_CHAIN_V5}
          setEnabled={setOpen}
          nft={{ id: tokenId, metadata: { id: tokenId, name: displayName } }}
          subscriptionContract={contract}
          validPass={!expired}
          expiresAt={expiresAt}
          type={kind}
        />
      )}
    </div>
  )
}

export const getServerSideProps: GetServerSideProps<RenewPageProps> = async ({ params, res }) => {
  const kind = parseMembershipKind(params?.type)
  const tokenId = parseTokenId(params?.id)
  if (!kind || tokenId === null) return { notFound: true }

  const { loadRenewalPage } = await import('@/lib/subscription/renewalPipelineRead')
  const [membership, yearly] = await Promise.all([
    loadRenewalPage(kind, tokenId).catch((error) => {
      console.error('[renew] membership read failed', error)
      return undefined
    }),
    readPublicYearlyUsd(),
  ])
  const nowSec = Math.floor(Date.now() / 1000)
  if (membership === undefined) {
    res.statusCode = 503
    return { props: { membership: null, price: null, nowSec } }
  }
  if (!membership) return { notFound: true }
  const eth = kind === 'team' ? yearly.teamYearEth : yearly.citizenYearEth
  return {
    props: {
      membership,
      // Only a live quote is shown. The dialog has the exact price either way.
      price: eth && yearly.ethUsd ? { eth, usd: Math.round(eth * yearly.ethUsd) } : null,
      nowSec,
    },
  }
}
