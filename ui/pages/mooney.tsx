import type { GetStaticProps } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { mooneyBudgetForQuarter } from '@/lib/contributions/rewardPool'
import { getAllChainAddresses } from '@/lib/mooney/utils/contractAddresses'
import { DISTRIBUTION_DATE, TOKEN_DISTRIBUTION } from '@/lib/mooney/utils/tokenData'
import { getRetroCohort } from '@/lib/projectCycle/cycleQuarters'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import ContractAddresses from '@/components/mooney/ContractAddresses'
import styles from '@/components/mooney/Mooney.module.css'
import MooneyHowItWorks from '@/components/mooney/howItWorks/MooneyHowItWorks'

type MooneyProps = {
  /** The quarter now being rewarded, and its MOONEY in millions. */
  reward: { quarter: string; millions: string }
}

export default function Mooney({ reward }: MooneyProps) {
  return (
    <>
      <WebsiteHead
        title="MOONEY"
        description="MOONEY is MoonDAO's voting token. See how to buy it, lock it, and vote on which space projects get funded."
      />
      <DirectoryShell
        title="MOONEY"
        intro="The token members use to decide where MoonDAO's money goes."
        artwork="/assets/home-print/rainbow-dusk.webp"
        focus="70% 22%"
        details={
          <>
            <div className={`${home.actions} ${styles.cta}`}>
              <Link href="/get-mooney" className={home.button} data-cta-location="mooney_hero">
                Get MOONEY
              </Link>
              <Link href="/lock" className={home.ghost}>
                Lock it to vote
              </Link>
            </div>
            <dl className={styles.glance}>
              <div>
                <dt>Supply</dt>
                <dd>2.62 billion, fixed</dd>
              </div>
              <div>
                <dt>Networks</dt>
                <dd>
                  {getAllChainAddresses()
                    .map(({ chainName }) => chainName)
                    .join(', ')}
                </dd>
              </div>
            </dl>
          </>
        }
        action={
          <div className={styles.coin} aria-hidden>
            <Image src="/Original.png" alt="" width={300} height={313} priority />
          </div>
        }
      >
        <MooneyHowItWorks />
        <div className={styles.facts}>
          <section>
            <h2 className={home.title}>Where the MOONEY is</h2>
            <p>
              There are 2.62 billion, and no more will be made. This was the split in{' '}
              {DISTRIBUTION_DATE}, our last count.
            </p>
            <ul className={styles.list}>
              {TOKEN_DISTRIBUTION.map(({ name, share, note }) => (
                <li key={name}>
                  <span className={styles.name}>{name}</span>
                  <span className={styles.share}>{Math.round(share)}%</span>
                  <span className={styles.note}>{note}</span>
                  <span className={styles.bar} style={{ width: `${share}%` }} aria-hidden />
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className={home.title}>Check you have the real one</h2>
            <p>These are the only official MOONEY contracts.</p>
            <ContractAddresses />
          </section>
          <section>
            <h2 className={home.title}>Earn it</h2>
            <p>
              Projects and contributors share {reward.millions} million MOONEY for {reward.quarter},
              locked for four years. The amount started at 15 million in Q4 2022 and drops 5% every
              quarter.
            </p>
            <p>
              <Link href="/project-system-docs" className={home.link}>
                How project rewards work
              </Link>
            </p>
          </section>
        </div>
      </DirectoryShell>
      <NoticeFooter
        defaultTitle="Need Help?"
        defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
        defaultButtonText="Submit a Ticket"
        defaultButtonLink="https://moondao.com/discord"
        isFullwidth
      />
    </>
  )
}

export const getStaticProps: GetStaticProps<MooneyProps> = async () => {
  const { quarter, year } = getRetroCohort()
  return {
    props: {
      reward: {
        quarter: `Q${quarter} ${year}`,
        millions: (mooneyBudgetForQuarter(year, quarter) / 1_000_000).toFixed(1),
      },
    },
  }
}
