import { ChevronDownIcon } from '@heroicons/react/24/outline'
import type { ReactNode } from 'react'
import styles from './Game.module.css'

/** One line until it is opened. */
export default function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={styles.fold}>
      <summary>
        {title}
        <ChevronDownIcon aria-hidden />
      </summary>
      <div>{children}</div>
    </details>
  )
}
