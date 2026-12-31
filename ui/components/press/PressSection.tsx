import { ReactNode } from 'react'
import list from '../directory/LinkList.module.css'
import styles from './Press.module.css'

type PressSectionProps = {
  id: string
  title: string
  note?: string
  children: ReactNode
}

/** A titled block beside its content, laid out like `LinkList`. */
export default function PressSection({ id, title, note, children }: PressSectionProps) {
  return (
    <section id={id} className={`${list.group} ${styles.section}`}>
      <div>
        <h2 className={list.heading}>{title}</h2>
        {note && <p className={list.groupNote}>{note}</p>}
      </div>
      <div>{children}</div>
    </section>
  )
}
