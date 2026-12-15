import Link from 'next/link'
import { EB_TEAM_ID } from 'const/config'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import Container from '../../components/layout/Container'
import ContentLayout from '../../components/layout/ContentLayout'
import WebsiteHead from '../../components/layout/Head'
import { NoticeFooter } from '../../components/layout/NoticeFooter'

const ADMIN_LINKS = [
  {
    href: '/admin/citizen-invites',
    title: 'Citizen Invite Links',
    description: 'Generate one-time citizenship invites at 100%, 50%, or 20% off.',
  },
  {
    href: '/admin/financial-overview',
    title: 'Financial Overview',
    description: 'Assets, burn rate, revenue, and runway.',
  },
  {
    href: '/admin/analytics',
    title: 'Site Analytics',
    description: 'Who visits moondao.com, how they arrive, and what they do.',
  },
  {
    href: '/projects',
    title: 'Project Cycle',
    description:
      'Advance the project cycle, tally votes, and add completed projects to retroactive rewards. Operator controls are at the top of the projects page.',
  },
  {
    href: `/team/${EB_TEAM_ID}`,
    title: 'Executive Rewards',
    description: 'Quarterly Executive Branch reward report on the Executive team page.',
  },
]

export default function AdminHome() {
  useChainDefault()

  return (
    <>
      <WebsiteHead title="Admin" description="Operator tools for MoonDAO." />
      <section className="mt-5 flex w-full animate-fadeIn flex-col items-start justify-start">
        <Container>
          <ContentLayout
            header="Admin"
            headerSize="40px"
            description="Operator tools. Each page checks that the signed-in wallet is an operator."
            mainPadding
            mode="compact"
            isProfile={true}
          >
            <ul className="grid w-full max-w-[900px] gap-3">
              {ADMIN_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="block rounded-xl border border-white/10 bg-black/20 p-5 transition hover:border-white/25 hover:bg-white/5"
                  >
                    <span className="font-heading text-lg font-semibold text-white">
                      {item.title}
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-gray-300">
                      {item.description}
                    </span>
                    <span className="mt-3 block font-mono text-xs text-slate-400">{item.href}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </ContentLayout>
          <NoticeFooter />
        </Container>
      </section>
    </>
  )
}
