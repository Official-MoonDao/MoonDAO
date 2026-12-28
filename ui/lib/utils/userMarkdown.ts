import type { ComponentProps } from 'react'
import type ReactMarkdown from 'react-markdown'
import { defaultUrlTransform } from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize'

type MarkdownProps = ComponentProps<typeof ReactMarkdown>

const PASTED_PICTURE = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i

const schema = {
  ...defaultSchema,
  protocols: { ...defaultSchema.protocols, src: ['http', 'https', 'data'] },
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

/**
 * For text that anyone can submit. Simple HTML such as `<br>` still works;
 * whatever isn't plain formatting is dropped. Plugins that add their own
 * elements go after these.
 */
export const userHtml: NonNullable<MarkdownProps['rehypePlugins']> = [
  rehypeRaw,
  [rehypeSanitize, schema],
]

const videoSchema = {
  ...schema,
  tagNames: [...(defaultSchema.tagNames ?? []), 'iframe'],
  attributes: {
    ...defaultSchema.attributes,
    iframe: [
      [
        'src',
        /^https:\/\/(?:(?:www\.)?youtube(?:-nocookie)?\.com\/embed|player\.vimeo\.com\/video)\//,
      ] as [string, RegExp],
      'title',
      'allow',
      'allowFullScreen',
    ],
  },
}

/** Same as `userHtml`, for text stored as HTML, not Markdown. Also keeps YouTube and Vimeo videos. */
export const storedHtml = (html: string): NonNullable<MarkdownProps['rehypePlugins']> => [
  () => () => ({ type: 'root', children: [{ type: 'raw', value: html }] } as any),
  rehypeRaw,
  [rehypeSanitize, videoSchema],
]
