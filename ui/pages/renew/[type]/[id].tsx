import CitizenABI from 'const/abis/Citizen.json'
import TeamABI from 'const/abis/Team.json'
import { CITIZEN_ADDRESSES, DEFAULT_CHAIN_V5, TEAM_ADDRESSES } from 'const/config'
import type { GetServerSideProps } from 'next'
import { useEffect, useState } from 'react'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { readPublicYearlyUsd } from '@/lib/subscription/readPublicYearUsd'
import { useReopenRenewalAfterOnramp } from '@/lib/subscription/renewalOnrampResume'
import { takeRenewalPaid } from '@/lib/subscription/renewalPaid'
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
import CheckIcon from '@/components/citizenship/CheckIcon'
import Backdrop from '@/components/home/citizen/Backdrop'
import home from '@/components/home/citizen/CitizenHome.module.css'
import s from '@/components/home/citizen/Sections.module.css'
import form from '@/components/layout/Form.module.css'
import Head from '@/components/layout/Head'
import IPFSRenderer from '@/components/layout/IPFSRenderer'
import MessagePage from '@/components/layout/MessagePage'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import NonprofitTeamPrice from '@/components/subscription/NonprofitTeamPrice'
import styles from '@/components/subscription/RenewPage.module.css'
import { SubscriptionModal } from '@/components/subscription/SubscriptionModal'

type Price = {
  eth: number
  usd: number
  /** What the years after this one cost, in dollars, when that is more. */
  laterUsd: number | null
  /** What listed nonprofits and schools pay for a Team, in dollars. */
  nonprofitUsd: number | null
} | null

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
      <>
        <Head
          title="Extend your membership"
          description="Extend a MoonDAO membership for another year."
          robots="noindex, nofollow"
        />
        <MessagePage
          title="We couldn’t load this membership"
          text="Nothing was charged. Refresh the page to try again."
        />
      </>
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
  const [paid, setPaid] = useState<{ endedAt: number } | null>(null)
  useEffect(() => {
    const payment = takeRenewalPaid(kind, tokenId)
    if (payment) setPaid(payment)
  }, [kind, tokenId])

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
    <>
      <Head
        title={`Extend ${displayName}`}
        description={`Extend this MoonDAO ${noun} for another year.`}
        robots="noindex, nofollow"
      />
      <div className={home.root}>
        <section className={`${home.print} ${styles.hero}`} data-cta-location="renew_page">
          <Backdrop src="/assets/home-print/earthrise.webp" focus="68% 40%" priority>
            <div className={styles.shade} />
          </Backdrop>
          <div className={`${home.wrap} ${styles.grid}`}>
            <div>
              {image && (
                <IPFSRenderer
                  src={image}
                  alt={displayName}
                  width={224}
                  height={224}
                  className={styles.photo}
                />
              )}
              <h1 className={`${home.display} ${styles.title}`}>{title}</h1>
              <p className={`${home.lead} ${styles.status}`} data-testid="renew-status">
                {expiresAt > 0
                  ? `This ${noun} ${expiryPhrase(daysLeft)}, on ${formatRenewalDate(expiresAt)}.`
                  : `This ${noun} isn’t active right now.`}
              </p>

              {facts.length > 0 && (
                <dl className={styles.facts} data-testid="renew-facts">
                  {facts.map(({ figure, label }) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd className={home.figure}>{figure.toLocaleString('en-US')}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            <div className={styles.panel}>
              <h2 className={home.title}>{expired ? 'What comes back' : 'What stays on'}</h2>
              <ul className={s.included}>
                {KEEPS[kind].map((item) => (
                  <li key={item} className={s.includedItem}>
                    <CheckIcon />
                    {item}
                  </li>
                ))}
              </ul>

              {free ? (
                <p className={styles.price}>
                  <strong>Free for you</strong>
                </p>
              ) : (
                price && (
                  <p className={styles.price}>
                    <strong>About ${price.usd.toLocaleString('en-US')}</strong> for 12 months (
                    {trimEth(price.eth)} ETH)
                    {price.laterUsd && (
                      <span data-testid="renew-later-price">
                        . This is one more year at the price from before it went up. After that, a
                        year is about ${price.laterUsd.toLocaleString('en-US')}.
                      </span>
                    )}
                  </p>
                )
              )}

              {/* By the button, which is where a phone is still scrolled to after paying. */}
              {paid && (
                <p
                  role="status"
                  data-testid="renew-paid"
                  className={`${form.notice} ${styles.paid}`}
                  data-tone="good"
                >
                  <strong>Payment received. Thank you.</strong>{' '}
                  {expired || expiresAt <= paid.endedAt
                    ? 'The new date can take a minute to show here. You don’t need to pay again.'
                    : `This ${noun} runs through ${formatRenewalDate(expiresAt)}.`}
                </p>
              )}

              <div className={styles.action}>
                {!authenticated ? (
                  <button
                    type="button"
                    data-testid="renew-sign-in"
                    onClick={() => login()}
                    className={home.button}
                  >
                    Sign in to extend
                  </button>
                ) : !address ? (
                  <p role="status" data-testid="renew-connecting" className={form.notice}>
                    Connecting your wallet… If this takes long, refresh the page or sign out and
                    back in.
                  </p>
                ) : canExtend ? (
                  <button
                    type="button"
                    data-testid="renew-extend"
                    onClick={() => setOpen(true)}
                    className={home.button}
                  >
                    {isTeam ? 'Extend Team' : 'Extend Citizenship'}
                  </button>
                ) : (
                  <p data-testid="renew-wrong-wallet" className={form.notice} data-tone="warn">
                    You’re using a different wallet. Switch to, or sign in with, the one that holds
                    this Citizenship ({owner.slice(0, 6)}…{owner.slice(-4)}) to extend it.
                  </p>
                )}
              </div>
              <p className={styles.terms}>
                {expired
                  ? 'A new year starts the day you extend.'
                  : 'The new year is added to the time you have left.'}{' '}
                You pay once and it never renews by itself.
                {isTeam && ' Anyone on your team can pay, with no Safe approval needed.'}
              </p>
              {price?.nonprofitUsd && (
                <p className={styles.terms}>
                  <NonprofitTeamPrice price={`about $${price.nonprofitUsd}`} />
                </p>
              )}
              <p className={styles.terms}>
                Questions? <a href="mailto:info@moondao.com">info@moondao.com</a>
              </p>
            </div>
          </div>
        </section>
      </div>
      <NoticeFooter isFullwidth />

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
    </>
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
  const isTeam = kind === 'team'
  const fullEth = isTeam ? yearly.teamYearEth : yearly.citizenYearEth
  const eth = membership.keptYearEth ?? fullEth
  const usd = (amount: number | null) =>
    amount && yearly.ethUsd ? Math.round(amount * yearly.ethUsd) : null
  return {
    props: {
      membership,
      // Only a live quote is shown. The dialog has the exact price either way.
      price:
        eth && yearly.ethUsd
          ? {
              eth,
              usd: usd(eth)!,
              laterUsd: membership.keptYearEth ? usd(fullEth) : null,
              nonprofitUsd: isTeam ? usd(yearly.teamNonprofitEth) : null,
            }
          : null,
      nowSec,
    },
  }
}
