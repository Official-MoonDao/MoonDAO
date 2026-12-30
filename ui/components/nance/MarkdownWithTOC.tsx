import { trimActionsFromBody } from '@nance/nance-sdk'
import { h } from 'hastscript'
import ReactMarkdown from 'react-markdown'
import rehypeAutolinkHeadings from 'rehype-autolink-headings'
import rehypeSlug from 'rehype-slug'
import remarkGfm from 'remark-gfm'
import { joinSplitTableRows } from '@/lib/utils/splitTableRows'
import { dropEmptyHeadings, userHtml, userUrl } from '@/lib/utils/userMarkdown'
import styles from './MarkdownWithTOC.module.css'

export default function MarkdownWithTOC({ body }: { body: string }) {
  // Text saved before the importer kept each table row on one line.
  const text = joinSplitTableRows(trimActionsFromBody(body), '<br>').text
  return (
    <article className={styles.body}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={userUrl}
        rehypePlugins={[
          ...userHtml,
          dropEmptyHeadings,
          rehypeSlug,
          [
            rehypeAutolinkHeadings,
            {
              content() {
                return [h('span.ml-2.hidden.group-hover:inline', '#')]
              },
              behavior: 'append',
            },
          ],
        ]}
        components={{
          // One level down: the page's own title is the main heading.
          h1: ({ node, ...props }) => <h2 className="group" {...props} />,
          h2: ({ node, ...props }) => <h3 className="group" {...props} />,
          h3: ({ node, ...props }) => <h4 className="group" {...props} />,
          h4: ({ node, ...props }) => <h5 className="group" {...props} />,
          h5: ({ node, ...props }) => <h6 className="group" {...props} />,
          h6: ({ node, ...props }) => <h6 className="group" {...props} />,
          // Focusable, so a keyboard can scroll it.
          table: ({ node, ...props }) => (
            <div className={styles.table} role="group" aria-label="Table" tabIndex={0}>
              <table {...props} />
            </div>
          ),
          img: ({ node, ...props }) => <img loading="lazy" {...props} />,
          iframe: ({ node, ...props }) =>
            props.src ? (
              <iframe
                {...props}
                title={props.title || 'Video'}
                loading="lazy"
                className={styles.video}
              />
            ) : null,
        }}
      >
        {text}
      </ReactMarkdown>
    </article>
  )
}
