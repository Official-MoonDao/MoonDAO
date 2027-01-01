import toast from 'react-hot-toast'
import form from './Form.module.css'
import styles from './ShareButtons.module.css'

type ShareButtonsProps = {
  url: string
  /** Post body; the URL is appended by X. */
  text: string
  /** Clipboard target. Defaults to `url` when copy and X should share one link. */
  copyUrl?: string
  className?: string
  shareLabel?: string
  copyLabel?: string
  /** Existing job and marketplace shares keep the tweet intent. */
  intent?: 'tweet' | 'post'
  buttonClassName?: string
  onShareClick?: () => void
  onCopied?: () => void
}

const XIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
)

const LinkIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path
      d="M10 14a4 4 0 0 0 5.7 0l3.6-3.6a4 4 0 0 0-5.7-5.7l-1.3 1.3M14 10a4 4 0 0 0-5.7 0l-3.6 3.6a4 4 0 0 0 5.7 5.7l1.3-1.3"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
)

/** Share-to-X plus copy-link pair, shared by job and marketplace listing pages. */
export default function ShareButtons({
  url,
  text,
  copyUrl,
  className = '',
  shareLabel = 'Share on X',
  copyLabel = 'Copy link',
  intent = 'tweet',
  buttonClassName = '',
  onShareClick,
  onCopied,
}: ShareButtonsProps) {
  const xShareHref = `https://x.com/intent/${intent}?text=${encodeURIComponent(
    text
  )}&url=${encodeURIComponent(url)}`
  const buttonClass = `${form.small} ${buttonClassName}`

  async function copyLink() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable')
      await navigator.clipboard.writeText(copyUrl ?? url)
      toast.success('Link copied.')
      onCopied?.()
    } catch {
      toast.error("The link wasn't copied. Try again.")
    }
  }

  return (
    <div className={`${styles.share} ${className}`}>
      <a
        id="share-on-x-button"
        href={xShareHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onShareClick}
        className={buttonClass}
      >
        <XIcon />
        {shareLabel}
      </a>
      <button id="copy-link-button" type="button" onClick={copyLink} className={buttonClass}>
        <LinkIcon />
        {copyLabel}
      </button>
    </div>
  )
}
