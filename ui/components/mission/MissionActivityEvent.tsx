import Link from 'next/link'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { useENS } from '@/lib/utils/hooks/useENS'
import { formatHistoricalDate } from '@/lib/utils/timestamp'
import DirectoryImage from '@/components/directory/DirectoryImage'
import styles from './Mission.module.css'

export type MissionActivityEventProps = {
  /** What happened, such as "gave 0.1 ETH". */
  what: React.ReactNode
  memo?: string
  address?: string
  citizen?: { id: string | number; name?: string; image?: string | null } | null
  timestamp?: number
}

export default function MissionActivityEvent({
  what,
  memo,
  address,
  citizen,
  timestamp,
}: MissionActivityEventProps) {
  // Citizens go by their own name, so only everyone else needs a lookup.
  const { data: ens } = useENS(citizen ? undefined : address)
  const name =
    citizen?.name || ens?.name || (address ? `${address.slice(0, 6)}…${address.slice(-4)}` : '')

  return (
    <li className={styles.event}>
      <span className={styles.avatar}>
        <DirectoryImage src={citizen?.image ?? undefined} name={name || '•'} sizes="44px" />
      </span>
      <div className="min-w-0">
        {name &&
          (citizen?.name ? (
            <Link
              href={`/citizen/${generatePrettyLinkWithId(citizen.name, String(citizen.id))}`}
              className={styles.who}
            >
              {name}
            </Link>
          ) : (
            <p className={styles.who}>{name}</p>
          ))}
        <p className={styles.what}>{what}</p>
        {memo && <p className={styles.memo}>{memo}</p>}
      </div>
      {!!timestamp && (
        <time className={styles.when} dateTime={new Date(timestamp * 1000).toISOString()}>
          {formatHistoricalDate(timestamp)}
        </time>
      )}
    </li>
  )
}
