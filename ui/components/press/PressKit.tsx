import Image from 'next/image'
import type { BrandAsset } from '@/lib/press/press-data'
import list from '../directory/LinkList.module.css'
import styles from './Press.module.css'

/** Downloads, except the logo pack, which lives on Google Drive. */
const linkTo = ({ href, external }: BrandAsset) =>
  external ? { href, target: '_blank', rel: 'noopener noreferrer' } : { href, download: '' }

export default function PressKit({
  brandAssets,
  imagery,
}: {
  brandAssets: BrandAsset[]
  imagery: BrandAsset[]
}) {
  return (
    <>
      <ul className={styles.photos}>
        {imagery.map((image) => (
          <li key={image.href}>
            <a {...linkTo(image)}>
              <span className={styles.photo}>
                <Image src={image.href} alt="" fill sizes="(max-width: 640px) 50vw, 20rem" />
              </span>
              <h3>{image.name}</h3>
              <p>Download</p>
            </a>
          </li>
        ))}
      </ul>
      <ul className={list.list}>
        {brandAssets.map((asset) => (
          <li key={asset.href}>
            <a className={list.row} {...linkTo(asset)}>
              <h3 className={list.title}>
                {asset.name}
                <span aria-hidden> {asset.external ? '↗' : '↓'}</span>
              </h3>
              <p className={list.note}>{asset.description}</p>
            </a>
          </li>
        ))}
      </ul>
    </>
  )
}
