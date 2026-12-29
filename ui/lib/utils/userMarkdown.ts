import type { ComponentProps } from 'react'
import type ReactMarkdown from 'react-markdown'
import { defaultUrlTransform } from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'

type MarkdownProps = ComponentProps<typeof ReactMarkdown>

const PASTED_PICTURE = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i

const VIDEO_PLAYER =
  /^https:\/\/(?:(?:www\.)?youtube(?:-nocookie)?\.com\/embed|player\.vimeo\.com\/video)\//

const schema = {
  ...defaultSchema,
  protocols: { ...defaultSchema.protocols, src: ['http', 'https', 'data'], poster: ['https'] },
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    'center',
    'figcaption',
    'figure',
    'iframe',
    'mark',
    'small',
    'u',
    'video',
  ],
  attributes: {
    ...defaultSchema.attributes,
    // YouTube and Vimeo players only.
    iframe: [['src', VIDEO_PLAYER] as [string, RegExp], 'title', 'allow', 'allowFullScreen'],
    video: ['src', 'poster', 'controls'],
  },
}

/** Google Docs wraps every link in a redirect. Returns where it really goes. */
export function unwrapGoogleRedirect(url: string): string {
  try {
    const { hostname, pathname, searchParams } = new URL(url)
    if (!/^(www\.)?google\.com$/.test(hostname) || pathname !== '/url') return url
    const target = searchParams.get('q') || searchParams.get('url') || ''
    return /^https?:\/\//i.test(target) ? target : url
  } catch {
    return url
  }
}

/** Keeps pictures pasted into a document, which react-markdown drops by default. */
export const userUrl: NonNullable<MarkdownProps['urlTransform']> = (url, key) =>
  key === 'src' && PASTED_PICTURE.test(url) ? url : defaultUrlTransform(unwrapGoogleRedirect(url))

type TreeNode = {
  type?: string
  tagName?: string
  value?: string
  properties?: Record<string, unknown>
  children?: TreeNode[]
}

const PREFIX = 'user-content-'

/**
 * The step above puts a prefix on every `id` and `name`, so submitted text can't take
 * over one the page uses. Points the text's own links, footnotes included, at the new names.
 */
function followRenamedAnchors() {
  return (tree: TreeNode) => {
    const names = new Set<string>()
    const links: Record<string, unknown>[] = []
    const visit = (node: TreeNode) => {
      const { properties } = node
      if (properties) {
        for (const name of [properties.id, properties.name]) {
          if (typeof name === 'string') names.add(name)
        }
        if (node.tagName === 'a' && String(properties.href ?? '').startsWith('#')) {
          links.push(properties)
        }
      }
      node.children?.forEach(visit)
    }
    visit(tree)

    for (const link of links) {
      const target = String(link.href).slice(1)
      if (!names.has(target) && names.has(PREFIX + target)) link.href = `#${PREFIX}${target}`
    }
  }
}

const HEADING = /^h[1-6]$/
const SHOWS_WITHOUT_WORDS = new Set(['img', 'video', 'iframe'])

const hasContent = (node: TreeNode): boolean =>
  node.type === 'text'
    ? Boolean(node.value?.trim())
    : SHOWS_WITHOUT_WORDS.has(node.tagName ?? '') || Boolean(node.children?.some(hasContent))

/**
 * A blank line styled as a heading in Google Docs arrives as a heading with no words: a
 * gap on the page and an empty stop for screen readers. Goes before plugins that add to headings.
 */
export function dropEmptyHeadings() {
  return (tree: TreeNode) => {
    const visit = (node: TreeNode) => {
      if (!node.children) return
      node.children = node.children.filter(
        (child) => !(HEADING.test(child.tagName ?? '') && !hasContent(child))
      )
      node.children.forEach(visit)
    }
    visit(tree)
  }
}

const clean = [rehypeRaw, [rehypeSanitize, schema], followRenamedAnchors] as NonNullable<
  MarkdownProps['rehypePlugins']
>

/**
 * For text that anyone can submit. Simple HTML such as `<br>` still works, and so do
 * YouTube and Vimeo videos; whatever isn't plain formatting is dropped. Plugins that
 * add their own elements go after these.
 */
export const userHtml = clean

/** Same as `userHtml`, for text stored as HTML, not Markdown. */
export const storedHtml = (html: string): NonNullable<MarkdownProps['rehypePlugins']> => [
  () => () => ({ type: 'root', children: [{ type: 'raw', value: html }] } as any),
  ...clean,
]
