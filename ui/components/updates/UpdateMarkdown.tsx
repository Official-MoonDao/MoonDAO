import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import rehypeSlug from 'rehype-slug'
import remarkGfm from 'remark-gfm'
import { parseUpdateBlock } from '@/lib/updates/blocks'
import { startsAtTopLevel } from '@/lib/updates/sections'
import DocsLink from '@/components/docs/DocsLink'
import home from '@/components/home/citizen/CitizenHome.module.css'
import prose from '@/components/nance/MarkdownWithTOC.module.css'
import UpdateBlock from './blocks/UpdateBlock'
import styles from './Article.module.css'

function isRoute(href?: string): boolean {
  return !!href && href.startsWith('/') && !href.startsWith('//')
}

function isAnchor(href?: string): boolean {
  return !!href && href.startsWith('#')
}

const newTab = { target: '_blank', rel: 'noopener noreferrer' }

function textOf(node: any): string {
  if (!node) return ''
  if (node.type === 'text') return node.value
  return (node.children || []).map(textOf).join('')
}

/** A fenced ```chart (or stats, heatmap, ledger) block, if `pre` holds one. */
function blockFromPre(node: any) {
  const code = node?.children?.find((c: any) => c.type === 'element' && c.tagName === 'code')
  const classes: string[] = code?.properties?.className || []
  const lang = classes.find((c) => c.startsWith('language-'))?.slice('language-'.length)
  if (!lang) return null
  return parseUpdateBlock(lang, textOf(code).trim())
}

const COMPONENTS: Components = {
  h2: ({ node: _n, ...props }) => <h2 className={styles.section} {...props} />,
  a: ({ node, href, children, ...props }) => {
    // Newsletter issues mark their call-to-action links as buttons.
    if (node?.properties?.dataButton) {
      return (
        <span className={styles.action}>
          <a href={href} className={home.button} {...(isRoute(href) ? {} : newTab)}>
            {children}
          </a>
        </span>
      )
    }
    if (isAnchor(href)) {
      return (
        <a href={href} {...props}>
          {children}
        </a>
      )
    }
    if (isRoute(href)) return <DocsLink href={href || '/updates'}>{children}</DocsLink>
    return (
      <a href={href} {...newTab} {...props}>
        {children}
      </a>
    )
  },
  img: ({ node: _n, alt, ...props }) => (
    <img className={styles.picture} alt={alt ?? ''} loading="lazy" {...props} />
  ),
  figure: ({ node: _n, ...props }) => <figure className={styles.figure} {...props} />,
  video: ({ node: _n, ...props }) => <video className={styles.picture} {...props} />,
  iframe: ({ node: _n, title, src }) => (
    <iframe
      src={src}
      title={title || 'Video'}
      className={styles.frame}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
      allowFullScreen
      loading="lazy"
    />
  ),
  blockquote: ({ node: _n, ...props }) => <blockquote className={styles.quote} {...props} />,
  aside: ({ node, children }) => {
    const title = (node?.properties?.dataTitle as string) || undefined
    return (
      <aside className={styles.aside}>
        {title && <p className={styles.asideTitle}>{title}</p>}
        {children}
      </aside>
    )
  },
  summary: ({ node: _n, children, ...props }) => (
    <summary {...props}>
      <span>{children}</span>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </summary>
  ),
  pre: ({ node, ...props }) => {
    const block = blockFromPre(node)
    return block ? <UpdateBlock block={block} /> : <pre tabIndex={0} {...props} />
  },
  // Scrolls by itself when it is wider than the screen, so the page never does.
  table: ({ node: _n, ...props }) => (
    <div className={prose.table} role="region" aria-label="Table" tabIndex={0}>
      <table {...props} />
    </div>
  ),
}

/** For a post whose sections are `h1`: every heading one level down. */
const ONE_DOWN: Components = {
  ...COMPONENTS,
  h1: COMPONENTS.h2,
  h2: 'h3',
  h3: 'h4',
  h4: 'h5',
  h5: 'h6',
}

/**
 * Long-form renderer. `rehypeRaw` is safe here because updates arrive only via
 * reviewed commits to this repo, never from user-submitted content. Newsletter
 * issues are MoonDAO's own Kit broadcasts, and `kitHtmlToMarkdown` escapes all
 * of their text and writes the only raw HTML they contain.
 */
export default function UpdateMarkdown({ body }: { body: string }) {
  return (
    <div className={`${prose.body} ${styles.body}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeSlug, rehypeRaw]}
        components={startsAtTopLevel(body) ? ONE_DOWN : COMPONENTS}
      >
        {body}
      </ReactMarkdown>
    </div>
  )
}
