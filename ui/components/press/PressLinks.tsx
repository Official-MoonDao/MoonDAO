import { useState } from 'react'
import LinkList, { LinkItem } from '../directory/LinkList'
import list from '../directory/LinkList.module.css'
import styles from './Press.module.css'

type PressLinksProps = {
  id: string
  heading: string
  note?: string
  items: LinkItem[]
  /** How many to show at first. */
  limit?: number
  /** A last row, for more elsewhere. */
  more?: LinkItem
}

export default function PressLinks({ id, items, limit, more, ...rest }: PressLinksProps) {
  const [all, setAll] = useState(false)
  const cut = !all && limit !== undefined && items.length > limit
  const shown = cut ? items.slice(0, limit) : items

  return (
    <div id={id} className={styles.section}>
      <LinkList {...rest} items={!cut && more ? [...shown, more] : shown}>
        {cut && (
          <li>
            <button type="button" className={list.row} onClick={() => setAll(true)}>
              <span className={list.title}>Show all {items.length}</span>
            </button>
          </li>
        )}
      </LinkList>
    </div>
  )
}
