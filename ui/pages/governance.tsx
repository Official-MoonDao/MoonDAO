import { usePrivy } from '@privy-io/react-auth'
import toast from 'react-hot-toast'
import directory from '@/components/directory/Directory.module.css'
import DirectoryShell from '@/components/directory/DirectoryShell'
import LinkList from '@/components/directory/LinkList'
import list from '@/components/directory/LinkList.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

const VOTE = [
  {
    title: 'Projects',
    note: 'Which space projects MoonDAO funds each quarter.',
    href: '/projects',
  },
  {
    title: 'Proposals',
    note: 'How MoonDAO runs: budgets, rules and policy.',
    href: '/governance-proposals',
  },
  { title: 'Submit a proposal', note: 'Ask for funding or suggest a change.', href: '/proposals' },
]

const VOTING_POWER = [
  { title: 'Get MOONEY', note: "Swap for MoonDAO's governance token.", href: '/get-mooney' },
  { title: 'Lock MOONEY', note: 'Turns MOONEY into voting power.', href: '/lock' },
  {
    title: 'Bridge to Arbitrum',
    note: 'Move MOONEY from Ethereum to Arbitrum, where fees are lower.',
    href: '/bridge',
  },
]

const HOW_IT_WORKS = [
  {
    title: 'Constitution',
    note: 'How decisions get made, and who makes them.',
    href: '/constitution',
  },
  { title: 'Treasury', note: 'What MoonDAO holds and where it goes.', href: '/treasury' },
  { title: 'Town Hall', note: 'A live call every week.', href: '/townhall' },
  {
    title: 'City Hall',
    note: 'Where proposals are discussed, on Discord.',
    href: 'https://discord.com/channels/914720248140279868/1175882517149130892',
  },
  {
    title: 'Discord roles',
    note: 'Connect your wallet through Guild.xyz to unlock channels.',
    href: 'https://discord.com/channels/914720248140279868/945284940721975356',
  },
]

export default function Governance() {
  const { authenticated, exportWallet } = usePrivy()

  return (
    <>
      <WebsiteHead
        title="Governance"
        description="MoonDAO is run by its members. Vote on projects and proposals, get voting power, and read how decisions are made."
        image="/assets/MoonDAO-OG.png"
      />
      <DirectoryShell
        title="Governance"
        intro="MoonDAO is run by its members. They vote on projects, budgets and rules."
        artwork="/assets/home-print/city-dusk.webp"
        focus="50% 91%"
      >
        <div className={directory.belowHeader}>
          <LinkList heading="Vote" items={VOTE} />
          <LinkList
            heading="Get voting power"
            note="Votes come from locked MOONEY."
            items={VOTING_POWER}
          >
            {authenticated && (
              <li>
                <button
                  type="button"
                  className={list.row}
                  onClick={() =>
                    exportWallet().catch(() =>
                      toast.error('No Privy wallet found. Select one before exporting.')
                    )
                  }
                >
                  <h3 className={list.title}>Export your wallet</h3>
                  <p className={list.note}>
                    Use the wallet MoonDAO made for you in another wallet app.
                  </p>
                </button>
              </li>
            )}
          </LinkList>
          <LinkList heading="How it works" items={HOW_IT_WORKS} />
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
