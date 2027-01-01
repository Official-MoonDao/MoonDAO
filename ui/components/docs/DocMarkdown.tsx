import type { Root } from 'hast'
import { toJsxRuntime, type Components } from 'hast-util-to-jsx-runtime'
import { Fragment, jsx, jsxs } from 'react/jsx-runtime'
import { underTitle } from '@/lib/docs/underTitle'
import prose from '@/components/nance/MarkdownWithTOC.module.css'
import DocsLink from './DocsLink'
import styles from './Docs.module.css'

function isRoute(href?: string): boolean {
  return !!href && href.startsWith('/') && !href.startsWith('//')
}

/** Same-page anchor, including the `#` autolinks rehype adds to headings. */
function isAnchor(href?: string): boolean {
  return !!href && href.startsWith('#')
}

const COMPONENTS: Partial<Components> = {
  // Scrolls by itself when it is wider than the screen, so the page never does.
  table: ({ node: _n, ...props }) => (
    <div className={prose.table} role="region" aria-label="Table" tabIndex={0}>
      <table {...props} />
    </div>
  ),
  a: ({ node: _n, href, children, ...props }) => {
    if (isAnchor(href)) {
      return (
        <a href={href} {...props}>
          {children}
        </a>
      )
    }
    if (isRoute(href)) return <DocsLink href={href || '/docs'}>{children}</DocsLink>
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
        {children}
      </a>
    )
  },
  img: ({ node: _n, alt, ...props }) => <img alt={alt ?? ''} loading="lazy" {...props} />,
}

/**
 * A docs page body. The Markdown was parsed when the page was generated (see
 * `lib/docs/parseBody.ts`), so the browser doesn't download the parser.
 */
export default function DocMarkdown({ content, title }: { content: Root; title: string }) {
  return (
    <div className={`${prose.body} ${styles.text} docs-prose`}>
      {toJsxRuntime(underTitle(content, title), {
        Fragment,
        jsx: jsx as any,
        jsxs: jsxs as any,
        components: COMPONENTS,
        ignoreInvalidStyle: true,
        passKeys: true,
        passNode: true,
      })}
    </div>
  )
}
