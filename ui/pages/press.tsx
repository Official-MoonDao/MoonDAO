import { GetStaticProps } from 'next'
import formatPressDate from '@/lib/press/formatPressDate'
import {
  BRAND_ASSETS,
  CAMPAIGN_PRESS_CONTACT_EMAIL,
  MEDIA_COVERAGE,
  PODCAST_APPEARANCES,
  PRESS_BOILERPLATE,
  PRESS_CONTACT_EMAIL,
  PRESS_FACTS,
  PRESS_IMAGERY,
  PRESS_RELEASES,
  SPOKESPEOPLE,
  VIDEO_APPEARANCES,
  type MediaAppearance,
} from '@/lib/press/press-data'
import { listUpdates } from '@/lib/updates/loadUpdates'
import type { UpdateMeta } from '@/lib/updates/types'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from '@/components/press/Press.module.css'
import PressAbout from '@/components/press/PressAbout'
import PressKit from '@/components/press/PressKit'
import PressLinks from '@/components/press/PressLinks'
import PressSection from '@/components/press/PressSection'
import Spokespeople from '@/components/press/Spokespeople'

const JUMP_TO = [
  { id: 'about', label: 'About' },
  { id: 'press-kit', label: 'Logos and photos' },
  { id: 'spokespeople', label: 'Spokespeople' },
  { id: 'press-releases', label: 'Announcements' },
  { id: 'coverage', label: 'In the news' },
  { id: 'contact', label: 'Contact' },
]

const RELEASES = PRESS_RELEASES.map(({ title, url, date, source, summary }) => ({
  title,
  href: url,
  note: `${source}, ${formatPressDate(date)}. ${summary}`,
}))

const COVERAGE = MEDIA_COVERAGE.map(({ title, url, outlet, date }) => ({
  title,
  href: url,
  note: `${outlet}, ${formatPressDate(date)}`,
}))

const appearance = ({ title, url, program, date }: MediaAppearance) => ({
  title,
  href: url,
  note: date ? `${program}, ${formatPressDate(date)}` : program,
})

type PressProps = {
  recentUpdates: Pick<UpdateMeta, 'slug' | 'title' | 'date' | 'description'>[]
}

export default function Press({ recentUpdates }: PressProps) {
  return (
    <>
      <WebsiteHead
        title="Press"
        description="For journalists: facts about MoonDAO, logos, photos, spokespeople, announcements and past coverage."
        image="/assets/MoonDAO-OG.png"
      />
      <DirectoryShell
        title="Press"
        intro="Facts, photos and people to talk to."
        artwork="/assets/home-print/earthrise.webp"
        focus="50% 38%"
        action={
          <a href={`mailto:${PRESS_CONTACT_EMAIL}`} className={home.ghost}>
            Email us
          </a>
        }
      >
        <nav aria-label="On this page" className={styles.jump}>
          {JUMP_TO.map(({ id, label }) => (
            <a key={id} href={`#${id}`}>
              {label}
            </a>
          ))}
        </nav>
        <PressSection id="about" title="About MoonDAO" note="Use this text in your story.">
          <PressAbout boilerplate={PRESS_BOILERPLATE} facts={PRESS_FACTS} />
        </PressSection>
        <PressSection id="press-kit" title="Logos and photos" note="Cleared for editorial use.">
          <PressKit brandAssets={BRAND_ASSETS} imagery={PRESS_IMAGERY} />
        </PressSection>
        <PressSection id="spokespeople" title="Spokespeople" note="Available for interviews.">
          <Spokespeople people={SPOKESPEOPLE} />
        </PressSection>
        {recentUpdates.length > 0 && (
          <PressLinks
            id="updates"
            heading="Latest updates"
            items={recentUpdates.map(({ slug, title, date, description }) => ({
              title,
              href: `/updates/${slug}`,
              note: `${formatPressDate(date)}. ${description}`,
            }))}
            more={{ title: 'All updates', href: '/updates' }}
          />
        )}
        <PressLinks id="press-releases" heading="Announcements" items={RELEASES} limit={5} />
        <PressLinks id="coverage" heading="In the news" items={COVERAGE} limit={8} />
        <PressLinks
          id="appearances"
          heading="Podcasts"
          items={PODCAST_APPEARANCES.map(appearance)}
        />
        <PressLinks id="video" heading="Video" items={VIDEO_APPEARANCES.map(appearance)} />
        <PressSection id="contact" title="Contact">
          <div className={styles.contact}>
            <p>
              Email <a href={`mailto:${PRESS_CONTACT_EMAIL}`}>{PRESS_CONTACT_EMAIL}</a> with your
              story and deadline.
            </p>
            <p>
              For the Send Frank to Space campaign, email Brodeur Partners at{' '}
              <a href={`mailto:${CAMPAIGN_PRESS_CONTACT_EMAIL}`}>{CAMPAIGN_PRESS_CONTACT_EMAIL}</a>.
            </p>
          </div>
        </PressSection>
      </DirectoryShell>
      <NoticeFooter
        defaultTitle="Writing about MoonDAO?"
        defaultDescription="Ask us for interviews, photos or a comment."
        defaultButtonText="Email the press team"
        defaultButtonLink={`mailto:${PRESS_CONTACT_EMAIL}`}
        citizenTitle="Writing about MoonDAO?"
        citizenDescription="Ask us for interviews, photos or a comment."
        citizenButtonText="Email the press team"
        citizenButtonLink={`mailto:${PRESS_CONTACT_EMAIL}`}
        isFullwidth
      />
    </>
  )
}

export const getStaticProps: GetStaticProps<PressProps> = async () => ({
  props: {
    recentUpdates: listUpdates()
      .slice(0, 3)
      .map(({ slug, title, date, description }) => ({ slug, title, date, description })),
  },
})
