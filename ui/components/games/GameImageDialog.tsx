/** The share image, a photo or the view from orbit, full size, with ways to keep or post it. */
import home from '@/components/home/citizen/CitizenHome.module.css'
import SiteDialog from '@/components/layout/SiteDialog'
import styles from './Game.module.css'

export default function GameImageDialog({
  title,
  intro,
  url,
  alt,
  fileName,
  postUrl,
  isTouch,
  onClose,
}: {
  title: string
  /** Replaces the line on how to attach the image to a post. */
  intro?: string
  url: string
  alt: string
  fileName: string
  /** The X composer with the post filled in. */
  postUrl: string
  isTouch: boolean
  onClose: () => void
}) {
  return (
    <SiteDialog
      id="game-image"
      title={title}
      intro={
        intro ??
        `${
          isTouch
            ? 'Press and hold the image to save it'
            : 'Right-click the image to copy it, or save it'
        }, then attach it to your post.`
      }
      onClose={onClose}
      wide
      footer={
        <div className={styles.dialogActions}>
          <a href={postUrl} target="_blank" rel="noopener noreferrer" className={home.button}>
            Post on X
          </a>
          <a href={url} download={fileName} className={home.ghost}>
            Save image
          </a>
        </div>
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={alt} className={styles.dialogImage} />
    </SiteDialog>
  )
}
