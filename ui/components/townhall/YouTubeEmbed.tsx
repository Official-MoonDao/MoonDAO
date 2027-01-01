type YouTubeEmbedProps = {
  videoId: string
  /** What the video is, for screen readers. */
  title?: string
  className?: string
}

export default function YouTubeEmbed({
  videoId,
  title = 'YouTube video',
  className = '',
}: YouTubeEmbedProps) {
  return (
    <iframe
      className={`block aspect-video w-full rounded-xl border-0 ${className}`}
      style={{ background: 'var(--panel)' }}
      src={`https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1`}
      title={title}
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowFullScreen
      loading="lazy"
    />
  )
}
