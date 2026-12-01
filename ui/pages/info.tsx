import Link from 'next/link'
import React from 'react'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import Container from '../components/layout/Container'
import ContentLayout from '../components/layout/ContentLayout'
import WebsiteHead from '../components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

const InfoCard = ({
  icon,
  iconAlt,
  header,
  paragraph,
  link,
}: {
  icon?: string
  iconAlt?: string
  header?: string
  paragraph?: React.ReactNode
  link: string
}) => (
  <Link
    href={link}
    className="group flex w-full min-w-0 items-start gap-4 rounded-xl border border-white/10 bg-white/5 p-4 transition-colors hover:border-white/20 hover:bg-white/10"
  >
    {icon && (
      <img
        className="h-10 w-10 flex-shrink-0 object-contain md:h-12 md:w-12"
        src={icon}
        alt={iconAlt || ''}
      />
    )}
    <div className="min-w-0 flex-1">
      <h3 className="mb-1 break-words font-heading text-lg font-semibold text-white">{header}</h3>
      <div className="break-words text-sm leading-relaxed text-slate-300">{paragraph}</div>
    </div>
  </Link>
)

const infoCards = [
  {
    icon: '/assets/icon-news.svg',
    iconAlt: 'News and Updates',
    header: 'News & Updates',
    link: '/news',
    hovertext: 'Read More',
    paragraph:
      'Weekly updates from MoonDAO about projects, proposals, open votes, and other initiatives. Be sure to subscribe to get updates in your inbox.',
  },
  {
    icon: '/assets/icon-events.svg',
    iconAlt: 'Town Hall Summaries',
    header: 'Town Hall Summaries',
    link: '/townhall',
    hovertext: 'View Summaries',
    paragraph:
      'Weekly summaries of our Town Hall meetings with key topics, decisions, action items, and important updates for community members.',
  },
  {
    icon: '/assets/icon-about.svg',
    iconAlt: 'Documentation',
    header: 'Documentation',
    link: '/docs',
    hovertext: 'Read the Docs',
    paragraph:
      'Learn about how MoonDAO operates, how you can contribute or propose a project, read about our mission and vision, and more.',
  },
  {
    icon: '/assets/icon-analytics.svg',
    iconAlt: 'MoonDAO Treasury',
    header: 'Treasury',
    link: '/treasury',
    hovertext: 'Learn More',
    paragraph:
      'Transparent data and analytics related to our treasury, token, transactions, and more.',
  },
  {
    icon: '/assets/icon-contract.svg',
    iconAlt: 'FAQ',
    header: 'FAQ',
    link: '/faq',
    hovertext: 'Read the FAQ',
    paragraph: 'Find answers to common questions about MoonDAO, projects, and more.',
  },
]

const Info: React.FC = () => {
  const title = 'Information Center'
  const description = "Learn More About The Internet's Space Program"
  const image = '/assets/MoonDAO-OG.png'

  useChainDefault()

  return (
    <>
      <WebsiteHead title={title} description={description} image={image} />
      <section>
        <Container>
          <ContentLayout
            header="Info Center"
            headerSize="max(20px, 3vw)"
            description="News, docs, events, and treasury analytics."
            preFooter={
              <NoticeFooter
                defaultImage="../assets/MoonDAO-Logo-White.svg"
                defaultTitle="Need Help?"
                defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
                defaultButtonText="Submit a Ticket"
                defaultButtonLink="https://moondao.com/discord"
                imageWidth={200}
                imageHeight={200}
              />
            }
            mainPadding
            mode="compact"
            popOverEffect={false}
            isProfile
          >
            <div className="grid grid-cols-1 gap-3 pb-4 md:grid-cols-2 md:gap-4">
              {infoCards.map((card) => (
                <InfoCard
                  key={card.link}
                  icon={card.icon}
                  iconAlt={card.iconAlt}
                  header={card.header}
                  paragraph={card.paragraph}
                  link={card.link}
                />
              ))}
            </div>
          </ContentLayout>
        </Container>
      </section>
    </>
  )
}

export default Info
