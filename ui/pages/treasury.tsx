import type { InferGetStaticPropsType } from 'next'
import { COUNTED_SAFES } from '@/lib/treasury/aum-onchain'
import { shortAddress } from '@/lib/treasury/walletActivity'
import TreasuryPage from '@/components/dashboard/treasury/TreasuryPage'
import directory from '@/components/directory/Directory.module.css'
import DirectoryShell from '@/components/directory/DirectoryShell'
import LinkList from '@/components/directory/LinkList'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

const EXPLORERS: Record<string, string> = {
  ethereum: 'https://etherscan.io',
  arbitrum: 'https://arbiscan.io',
  polygon: 'https://polygonscan.com',
  base: 'https://basescan.org',
  optimism: 'https://optimistic.etherscan.io',
}

export default function Treasury({ wallets }: InferGetStaticPropsType<typeof getStaticProps>) {
  return (
    <>
      <Head
        title="Treasury"
        description="What MoonDAO holds, its latest token transfers, and the wallets it's kept in."
      />
      <DirectoryShell
        title="Treasury"
        intro="What MoonDAO holds, and where it goes."
        artwork="/assets/home-print/runway-lights.webp"
        focus="50% 24%"
      >
        <div className={directory.belowHeader}>
          <TreasuryPage />
          <LinkList
            heading="All wallets"
            note="Every wallet is public, so anyone can check it."
            items={wallets}
          />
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

export async function getStaticProps() {
  return {
    props: {
      wallets: COUNTED_SAFES.map(({ name, chain, address }) => ({
        title: name.replace(/^ETH /, 'Ethereum '),
        note: `${chain[0].toUpperCase()}${chain.slice(1)} · ${shortAddress(address)}`,
        href: `${EXPLORERS[chain]}/address/${address}`,
      })),
    },
  }
}
