import { ChevronDownIcon } from '@heroicons/react/24/outline'
import type { ReactNode } from 'react'
import b from './BasePanel.module.css'

/** One line until it is opened, for what a visitor may want but doesn't need. */
export default function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={b.fold}>
      <summary>
        {title}
        <ChevronDownIcon aria-hidden />
      </summary>
      <div className={b.foldBody}>{children}</div>
    </details>
  )
}
