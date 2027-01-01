import AdminPage from '../../components/admin/AdminPage'
import LinkList from '../../components/directory/LinkList'
import list from '../../components/directory/LinkList.module.css'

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
          name: 'Citizen invite links',
          href: '/admin/citizen-invites',
          description:
            'Generate one-time citizenship invite links at 100%, 50%, or 20% off the first year.',
        },
        {
          name: 'Financial overview',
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
          name: 'Site analytics',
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
          name: 'Operator panel',
          href: '/projects',
          description:
            'Advance the live cycle phase, run the Senate and Member Vote tallies, and mark projects eligible for retroactive rewards from the panel at the top of the Projects page.',
        },
        {
          name: 'Member vote audit',
          href: '/projects/audit',
          description:
            'Check the Member Vote tally for any quarter, voter by voter and project by project.',
        },
        {
          name: 'Retroactive rewards audit',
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
          name: 'Contributions export',
          href: `/api/contributions/export?cycle=${cycleId}`,
          description: `Download every contribution for the current quarter as a CSV for Senate review (change cycle=${cycleId} in the URL for another quarter).`,
          external: true,
        },
      ],
    },
  ]
}

// Operator-only index of the admin tools. Gated to the `OPERATORS` allowlist by
// `AdminPage`; every tool it links to is gated again on its own page and API, so
// this page only hides the list, it doesn't protect anything.
export default function AdminDashboard() {
  return (
    <AdminPage
      title="Admin"
      intro="Every operator tool in one place."
      description="Admin tools for MoonDAO operators."
      signIn="Sign in with an operator wallet to see the admin tools."
      notAllowed="This wallet isn’t on the operator allowlist, so it can’t see the admin tools."
    >
      {adminToolGroups().map((group) => (
        <LinkList
          key={group.title}
          heading={group.title}
          items={group.tools
            .filter((tool) => !tool.external)
            .map((tool) => ({ title: tool.name, note: tool.description, href: tool.href }))}
        >
          {group.tools
            .filter((tool) => tool.external)
            .map((tool) => (
              <li key={tool.href}>
                <a href={tool.href} className={list.row}>
                  <h3 className={list.title}>{tool.name}</h3>
                  <p className={list.note}>{tool.description}</p>
                </a>
              </li>
            ))}
        </LinkList>
      ))}
    </AdminPage>
  )
}
