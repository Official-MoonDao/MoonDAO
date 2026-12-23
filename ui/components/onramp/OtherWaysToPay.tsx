import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { useEffect, useId, useRef, useState } from 'react'
import type { PaymentOption, PaymentOptionId } from '@/lib/onramp/paymentOptions'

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
    <div data-testid="onramp-provider-select" className="border-t border-white/10">
      <button
        type="button"
        data-testid="onramp-other-ways"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-[48px] w-full items-center justify-between px-5 py-3 text-left text-sm text-neutral-300 transition-colors duration-150 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-400"
      >
        Other ways to pay
        <ChevronDownIcon
          aria-hidden
          className={`h-4 w-4 transition-transform duration-150 motion-reduce:transition-none ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>
      <ul ref={listRef} id={listId} hidden={!open} className="pb-2">
        {others.map((option) => (
          <li key={option.id}>
            <button
              type="button"
              data-testid={optionTestId(option, hasApplePayRow)}
              onClick={() => {
                setOpen(false)
                onSelect(option)
              }}
              className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-2 text-left transition-colors duration-150 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-400"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium text-white">{option.label}</span>
                {option.note && (
                  <span className="block text-xs leading-4 text-neutral-400">{option.note}</span>
                )}
              </span>
              <span className="shrink-0 text-xs text-neutral-400">{option.brand}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
