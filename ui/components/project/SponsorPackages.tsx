import { SPONSOR_PACKAGES, formatUSD, type SponsorPackage } from 'const/prizeSponsorship'
import { ReactNode } from 'react'
import styles from './Partnerships.module.css'

type SponsorPackagesProps = {
  /** In the order to show them. The first one is highlighted. */
  packages?: readonly SponsorPackage[]
  /** The line under each name. Its availability, unless the page knows better. */
  note?: (item: SponsorPackage) => ReactNode
}

/** What each sponsorship costs, where the money goes and what it includes. */
export default function SponsorPackages({
  packages = SPONSOR_PACKAGES,
  note = (item) => item.availability,
}: SponsorPackagesProps) {
  return (
    <ul className={styles.packages}>
      {packages.map((item) => (
        <li key={item.id}>
          <h3>{item.name}</h3>
          <p>{note(item)}</p>
          <p className={styles.price}>{formatUSD(item.priceUSD)}</p>
          <div className={styles.split} aria-hidden>
            <span style={{ width: `${(item.purseUSD / item.priceUSD) * 100}%` }} />
          </div>
          <dl className={styles.money}>
            <div>
              <dt>To the purse</dt>
              <dd>{formatUSD(item.purseUSD)}</dd>
            </div>
            <div>
              <dt>To run the prize</dt>
              <dd>{formatUSD(item.operationsUSD)}</dd>
            </div>
          </dl>
          <ul>
            {item.includes.map((benefit) => (
              <li key={benefit}>{benefit}</li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
