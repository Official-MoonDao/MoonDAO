import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { useEffect, useId, useRef, useState } from 'react'
import type { PaymentOption, PaymentOptionId } from '@/lib/onramp/paymentOptions'
import styles from './Onramp.module.css'

interface OtherWaysToPayProps {
  options: PaymentOption[]
  /** The option already on screen, left out of the list. */
  current: PaymentOptionId | null
  onSelect: (option: PaymentOption) => void
}

/** The account row stands in for Coinbase wherever Apple Pay isn't on offer. */
function optionTestId(option: PaymentOption, hasApplePayRow: boolean): string {
  if (option.id === 'coinbase-account' && !hasApplePayRow) return 'onramp-select-coinbase'
  return `onramp-select-${option.id}`
}

export function OtherWaysToPay({ options, current, onSelect }: OtherWaysToPayProps) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  const listRef = useRef<HTMLUListElement>(null)
  const hasApplePayRow = options.some((option) => option.id === 'coinbase')
  const others = options.filter((option) => option.id !== current)

  // On a short screen the list opens below the visible part of the dialog.
  useEffect(() => {
    if (open) listRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [open])

  return (
    <div data-testid="onramp-provider-select" className={styles.others}>
      <button
        type="button"
        data-testid="onramp-other-ways"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
        className={styles.othersButton}
      >
        Other ways to pay
        <ChevronDownIcon aria-hidden width={18} height={18} strokeWidth={2.2} />
      </button>
      <ul ref={listRef} id={listId} hidden={!open}>
        {others.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              data-testid={optionTestId(option, hasApplePayRow)}
              onClick={() => {
                setOpen(false)
                onSelect(option)
              }}
              className={styles.option}
            >
              <span>
                <b>{option.label}</b>
                {option.note && <small>{option.note}</small>}
              </span>
              <span className={styles.brand}>{option.brand}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
