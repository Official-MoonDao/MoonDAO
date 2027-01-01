import Link from 'next/link'
import { useIsExecutive } from '@/lib/operator/useIsExecutive'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import Container from '../../components/layout/Container'
import ContentLayout from '../../components/layout/ContentLayout'
import WebsiteHead from '../../components/layout/Head'
import { NoticeFooter } from '../../components/layout/NoticeFooter'

type AdminTool = {
  name: string
  href: string
  description: string
  // Plain <a> instead of a client-side route change (API downloads).
  external?: boolean
}

type AdminToolGroup = { title: string; tools: AdminTool[] }

// Contribution cycles are numbered year * 10 + quarter (2026 Q4 is 20264).
function currentCycleId(now = new Date()): number {
  return now.getUTCFullYear() * 10 + Math.floor(now.getUTCMonth() / 3) + 1
}

// The index of everything operators can reach. When you add an operator tool,
// add it here too: this page is how people find out it exists.
function adminToolGroups(): AdminToolGroup[] {
  const cycleId = currentCycleId()
  return [
    {
      title: 'Admin tools',
      tools: [
        {
          name: 'Citizen Invite Links',
          href: '/admin/citizen-invites',
          description:
            'Generate one-time citizenship invite links at 100%, 50%, or 20% off the first year.',
        },
        {
          name: 'Financial Overview',
          href: '/admin/financial-overview',
          description: 'See treasury assets, burn rate, revenue, and runway in one place.',
        },
        {
          name: 'Renewals',
          href: '/admin/renewals',
          description:
            'See which Teams and Citizens are due to renew, what each is worth, and a message ready to edit and send.',
        },
        {
          name: 'Site Analytics',
          href: '/admin/analytics',
          description:
            "See who's visiting moondao.com, how they find us, and what they do once they arrive.",
        },
        {
          name: 'Sponsors',
          href: '/admin/sponsors',
          description:
            'Track sponsor conversations, make a private pitch page for each company, and see how often it was read.',
        },
      ],
    },
    {
      title: 'Project cycle',
      tools: [
        {
          name: 'Operator Panel',
          href: '/projects',
          description:
            'Advance the live cycle phase, run the Senate and Member Vote tallies, and mark projects eligible for retroactive rewards from the panel at the top of the Projects page.',
        },
        {
          name: 'Member Vote Audit',
          href: '/projects/audit',
          description:
            'Check the Member Vote tally for any quarter, voter by voter and project by project.',
        },
        {
          name: 'Retroactive Rewards Audit',
          href: '/projects/retro-audit',
          description:
            'Check the retroactive rewards tally and each project’s share of the pool for any quarter.',
        },
      ],
    },
    {
      title: 'Contributions',
      tools: [
        {
          name: 'Contributions CSV Export',
          href: `/api/contributions/export?cycle=${cycleId}`,
          description: `Download every contribution for the current quarter as a CSV for Senate review (change cycle=${cycleId} in the URL for another quarter).`,
          external: true,
        },
      ],
    },
  ]
}

const cardClass =
  'group flex h-full flex-col gap-1 rounded-xl border border-white/10 bg-black/20 p-5 transition hover:border-blue-400/40 hover:bg-white/5'

function ToolCard({ tool }: { tool: AdminTool }) {
  const body = (
    <>
      <span className="font-heading font-semibold text-base text-white group-hover:text-blue-200">
        {tool.name}
      </span>
      <span className="text-sm leading-relaxed text-gray-300">{tool.description}</span>
      <span className="mt-auto break-all pt-2 font-mono text-[11px] text-gray-500">
        {tool.href}
      </span>
    </>
  )
  return tool.external ? (
    <a href={tool.href} className={cardClass}>
      {body}
    </a>
  ) : (
    <Link href={tool.href} className={cardClass}>
      {body}
    </Link>
  )
}

// Operator-only index of the admin tools. Gated to the `OPERATORS` allowlist
// on the client here; every tool it links to is gated again on its own page
// and API, so this page only hides the list, it doesn't protect anything.
export default function AdminDashboard() {
  useChainDefault()
  const { authenticated, login } = usePrivyAccount()
  const { isExecutive, status: authStatus, lastError } = useIsExecutive()

  const renderBody = () => {
    if (!authenticated) {
      return (
        <div className="bg-black/20 rounded-xl p-6 border border-white/10 text-center">
          <p className="text-gray-300 mb-4">Sign in with an operator wallet to see admin tools.</p>
          <button
            type="button"
            onClick={() => login()}
            className="px-6 py-3 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white font-medium rounded-lg transition"
          >
            Sign In
          </button>
        </div>
      )
    }

    if (authStatus === 'loading' || authStatus === 'idle') {
      return (
        <div className="bg-black/20 rounded-xl p-6 border border-white/10 text-center text-gray-300">
          Checking operator access…
        </div>
      )
    }

    if (authStatus === 'error') {
      return (
        <div className="bg-black/20 rounded-xl p-6 border border-amber-400/30 text-center">
          <p className="text-amber-200">
            Could not verify operator access{lastError ? ` (${lastError})` : ''}. Refresh to try
            again.
          </p>
        </div>
      )
    }

    if (!isExecutive) {
      return (
        <div className="bg-black/20 rounded-xl p-6 border border-rose-400/30 text-center">
          <p className="text-rose-300">
            This wallet isn&apos;t an authorized operator. Admin tools are limited to wallets on the
            operator allowlist.
          </p>
        </div>
      )
    }

    return (
      <div className="flex flex-col gap-8">
        {adminToolGroups().map((group) => (
          <div key={group.title} className="flex flex-col gap-3">
            <h2 className="text-xs uppercase tracking-wider text-gray-400">{group.title}</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.tools.map((tool) => (
                <ToolCard key={tool.href} tool={tool} />
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <>
      <WebsiteHead title="Admin" description="Admin tools for MoonDAO operators." />
      <section className="mt-5 flex w-full animate-fadeIn flex-col items-start justify-start">
        <Container>
          <ContentLayout
            header="Admin"
            headerSize="40px"
            description="Every operator tool in one place."
            mainPadding
            mode="compact"
            isProfile={true}
          >
            <div className="max-w-[1200px] w-full">{renderBody()}</div>
          </ContentLayout>
          <NoticeFooter />
        </Container>
      </section>
    </>
  )
}
