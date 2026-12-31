//server-side only: these packages are most of what a docs page used to download
import type { Root } from 'hast'
import { h } from 'hastscript'
import ReactMarkdown from 'react-markdown'
import rehypeAutolinkHeadings from 'rehype-autolink-headings'
import rehypeRaw from 'rehype-raw'
import rehypeSlug from 'rehype-slug'
import remarkGfm from 'remark-gfm'

/**
 * Markdown to the HTML tree `DocMarkdown` renders. The tree is taken from react-markdown
 * itself, after its URL checks, so a page comes out as if it had been parsed in the browser.
 */
export function parseDocBody(body: string): Root {
  let tree: Root | undefined
  const capture = () => (result: Root) => {
    tree = result
  }

  ReactMarkdown({
    children: body,
    remarkPlugins: [remarkGfm],
    rehypePlugins: [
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
      rehypeRaw,
      capture,
    ],
  })
  if (!tree) throw new Error('react-markdown produced no tree')

  // Source positions are most of the tree's size and nothing renders them. The round
  // trip also drops `undefined` values, which Next refuses in page props.
  return JSON.parse(
    JSON.stringify(tree, (key, value) => (key === 'position' ? undefined : value))
  )
}
