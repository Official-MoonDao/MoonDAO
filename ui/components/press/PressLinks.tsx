import { useRef } from 'react'
import useShowMore from '@/lib/utils/hooks/useShowMore'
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
  const section = useRef<HTMLDivElement>(null)
  const [count, showMore] = useShowMore(section, limit ?? items.length)
  const shown = items.slice(0, count)
  const cut = shown.length < items.length

  return (
    <div id={id} ref={section} className={styles.section}>
      <LinkList {...rest} items={!cut && more ? [...shown, more] : shown}>
        {cut && (
          <li>
            <button type="button" className={list.row} onClick={() => showMore(items.length)}>
              <span className={list.title}>Show all {items.length}</span>
            </button>
          </li>
        )}
      </LinkList>
    </div>
  )
}
