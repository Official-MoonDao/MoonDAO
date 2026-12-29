import { ANNOUNCE_PROJECT_BUDGET, MAX_BUDGET_USD } from 'const/config'
import { useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { getProposalTemplate } from '@/lib/nance'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from '@/components/project/ProjectSystem.module.css'

const TEMPLATE = getProposalTemplate(MAX_BUDGET_USD)

// The page has the only h1, so the template's headings show one level down.
const HEADINGS = { h1: 'h2', h2: 'h3', h3: 'h4', h4: 'h5' } as const

export default function ProposalTemplatePage() {
  const article = useRef<HTMLElement>(null)
  const [status, setStatus] = useState('')

  /** Copies it formatted, so headings and tables survive the paste into Google Docs. */
  async function copyTemplate() {
    const html = (article.current?.innerHTML ?? '').replace(
      /(<\/?h)([2-5])\b/g,
      (_, tag, level) => tag + (Number(level) - 1)
    )
    try {
      if (typeof ClipboardItem === 'undefined') await navigator.clipboard.writeText(TEMPLATE)
      else
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([TEMPLATE], { type: 'text/plain' }),
          }),
        ])
      setStatus('Copied. Now paste it into a new Google Doc.')
    } catch (error) {
      console.error('Copying the template failed:', error)
      setStatus("Your browser didn't let us copy it. Select the text below and copy it instead.")
    }
  }

  return (
    <>
      <WebsiteHead
        title="Project Proposal Template"
        description="Canonical MoonDAO project proposal template: novelty & prior art, lunar bridge, budget classes, IP disclosure, and pre-submit checklist."
      />
      <DirectoryShell
        title="Proposal template"
        intro="Copy it into a Google Doc, fill in every section, then import it on the proposal page."
        details={
          <>
            <div className={styles.cta}>
              <button type="button" className={home.button} onClick={copyTemplate}>
                Copy the template
              </button>
              <CitizenButton href="/proposals" variant="ghost">
                Send a proposal
              </CitizenButton>
            </div>
            <p role="status" className={styles.copied}>
              {status}
            </p>
          </>
        }
        artwork="/assets/home-print/control-land.webp"
      >
        <div className={styles.template}>
          {ANNOUNCE_PROJECT_BUDGET && (
            <p className={styles.closing}>
              This round, one project can get up to ${MAX_BUDGET_USD.toLocaleString('en-US')}.
            </p>
          )}
          <article ref={article} className={`${styles.paper} prose prose-invert max-w-none`}>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={HEADINGS}>
              {TEMPLATE}
            </ReactMarkdown>
          </article>
          <a
            className={home.link}
            href={`data:text/markdown;charset=utf-8,${encodeURIComponent(TEMPLATE)}`}
            download="moondao-project-proposal-template.md"
          >
            Download it as a text file
          </a>
        </div>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}
