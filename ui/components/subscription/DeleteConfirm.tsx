import { useState } from 'react'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import form from '../layout/Form.module.css'
import styles from './TeamPosts.module.css'

type DeleteConfirmProps = {
  id: string
  text: string
  label: string
  /** The network the wallet has to be on. */
  chain: any
  onDelete: () => Promise<void>
  onKeep: () => void
}

/** Asks before a job or listing goes, right under the button that was pressed. */
export default function DeleteConfirm({
  id,
  text,
  label,
  chain,
  onDelete,
  onKeep,
}: DeleteConfirmProps) {
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  return (
    <div className={`${form.notice} ${styles.confirm}`} data-tone="warn">
      <p>{text}</p>
      <div>
        <PrivyWeb3Button
          id={id}
          requiredChain={chain}
          label={label}
          loadingLabel="Deleting…"
          action={onDelete}
        />
        <button
          type="button"
          className={form.quiet}
          onClick={() => {
            onKeep()
            opener?.focus()
          }}
        >
          Keep it
        </button>
      </div>
    </div>
  )
}
