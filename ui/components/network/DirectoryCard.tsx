import Link from 'next/link'
import { locationName } from '@/lib/citizen/profile'
import { shortPlace } from '@/lib/network/shortPlace'
import { NetworkNFT } from '@/lib/network/types'
import { generatePrettyLink, generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { getAttribute } from '@/lib/utils/nft'
import DirectoryImage from '../directory/DirectoryImage'
import shared from '../directory/Directory.module.css'
import styles from './Network.module.css'

type DirectoryCardProps = { nft: NetworkNFT; priority?: boolean }

export function CitizenCard({ nft, priority }: DirectoryCardProps) {
  const { name, description, image, attributes } = nft.metadata
  const place = shortPlace(locationName(getAttribute(attributes as any, 'location')?.value))

  return (
    <Link
      href={`/citizen/${generatePrettyLinkWithId(name, nft.id.toString())}`}
      className={styles.citizen}
    >
      <span className={styles.portrait}>
        <DirectoryImage
          src={image}
          name={name}
          priority={priority}
          sizes="(min-width: 1100px) 20vw, (min-width: 700px) 25vw, 50vw"
        />
      </span>
      <h2 className={styles.name}>{name}</h2>
      {place && <p className={styles.place}>{place}</p>}
      {description && <p className={styles.bio}>{description}</p>}
    </Link>
  )
}

export function TeamCard({ nft, priority }: DirectoryCardProps) {
  const { name, description, image } = nft.metadata

  return (
    <Link href={`/team/${generatePrettyLink(name)}`} className={styles.team}>
      <span className={styles.emblem}>
        <DirectoryImage src={image} name={name} priority={priority} sizes="128px" />
      </span>
      <span className={styles.teamWords}>
        <h2 className={styles.name}>{name}</h2>
        {description && <p className={styles.teamText}>{description}</p>}
      </span>
    </Link>
  )
}

export function CardSkeleton({ team = false }: { team?: boolean }) {
  return (
    <div className={team ? styles.team : styles.citizen} aria-hidden>
      <span className={`${team ? styles.emblem : styles.portrait} ${shared.waiting}`} />
      <span className={team ? styles.teamWords : undefined}>
        <span className={`${shared.line} ${shared.waiting}`} />
        <span className={`${shared.line} ${shared.lineShort} ${shared.waiting}`} />
      </span>
    </div>
  )
}
