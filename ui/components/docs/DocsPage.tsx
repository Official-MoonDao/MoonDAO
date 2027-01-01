import { DEPLOYED_ORIGIN } from 'const/config'
import { docsHref } from '@/lib/docs/slug'
import type { DocsPageProps } from '@/lib/docs/types'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import DocsLayout from './DocsLayout'

const DISCORD = 'https://moondao.com/discord'

export default function DocsPage({ page }: { page: DocsPageProps }) {
  // Several routes serve the same page: the short routes (/faq), the frontmatter
  // alias slugs (/docs/tts-sweepstakes-rules), and the canonical
  // /docs/<slug>. Point them all at the canonical one.
  const canonical = `${DEPLOYED_ORIGIN}${docsHref(page.slug)}`

  return (
    <>
      <WebsiteHead
        title={page.title}
        description={page.description || `${page.title}, in the MoonDAO docs.`}
        keywords={page.keywords.join(', ')}
        canonical={canonical}
      />
      <DocsLayout page={page} />
      <NoticeFooter
        defaultTitle="Didn’t find it?"
        defaultDescription="Ask in the support channel on our Discord."
        defaultButtonText="Open Discord"
        defaultButtonLink={DISCORD}
        citizenTitle="Didn’t find it?"
        citizenDescription="Ask in the support channel on our Discord."
        citizenButtonText="Open Discord"
        citizenButtonLink={DISCORD}
        isFullwidth
      />
    </>
  )
}
