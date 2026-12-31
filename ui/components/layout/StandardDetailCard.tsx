import Link from 'next/link'
import DirectoryImage from '../directory/DirectoryImage'
import records from '../profile/Records.module.css'
import styles from './StandardDetailCard.module.css'

type StandardDetailCardProps = {
  title?: string
  paragraph?: string
  image?: string
  link?: string
}

/** A picture, a name and a line about it. With a link, the whole card opens it. */
export default function StandardDetailCard({
  title = '',
  paragraph,
  image,
  link,
}: StandardDetailCardProps) {
  const content = (
    <>
      {image && (
        <span className={styles.picture}>
          <DirectoryImage src={image} name={title} sizes="120px" />
        </span>
      )}
      <div className={styles.words}>
        <h3 className={styles.title}>{title}</h3>
        {paragraph && <p className={styles.text}>{paragraph}</p>}
      </div>
    </>
  )

  return link ? (
    <Link href={link} className={records.tile}>
      {content}
    </Link>
  ) : (
    <div className={records.tile}>{content}</div>
  )
}
