import ReactMarkdown from 'react-markdown'
import { storedHtml, userUrl } from '@/lib/utils/userMarkdown'

/** A mission's description, written by its team in a rich text editor and stored as HTML. */
export default function MissionDescription({
  html,
  className = '',
}: {
  html: string
  className?: string
}) {
  return (
    <div className={className}>
      <ReactMarkdown
        urlTransform={userUrl}
        rehypePlugins={storedHtml(html)}
        components={{
          iframe: ({ node, ...props }) =>
            props.src ? (
              <iframe {...props} title={props.title || 'Video'} className="aspect-video w-full" />
            ) : null,
        }}
      />
    </div>
  )
}
