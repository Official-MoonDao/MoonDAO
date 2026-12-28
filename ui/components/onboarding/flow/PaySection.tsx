import { ChevronDownIcon } from '@heroicons/react/20/solid'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ReactNode, useId, useState } from 'react'
import FlowButton from './FlowButton'
import LegalLine from './LegalLine'

type PaySectionProps = {
  /** What is being bought, for example "Citizen, 12 months". */
  item: string
  /** The headline price. */
  price: ReactNode
  /** Smaller, under the price: the exact ETH amount. */
  priceNote?: ReactNode
  /** The one line everybody should read before paying. */
  note?: ReactNode
  /** Everything else about the price, closed until asked for. */
  details?: ReactNode
  buttonId: string
  actionLabel: ReactNode
  pending?: boolean
  pendingLabel?: ReactNode
  disabled?: boolean
  error?: ReactNode
  onPay: () => void
}

/** Price, one button, and the terms that button accepts. */
export default function PaySection({
  item,
  price,
  priceNote,
  note,
  details,
  buttonId,
  actionLabel,
  pending = false,
  pendingLabel,
  disabled = false,
  error,
  onPay,
}: PaySectionProps) {
  const [open, setOpen] = useState(false)
  const reduceMotion = useReducedMotion()
  const detailsId = useId()

  return (
    <section aria-label="Payment" className="w-full">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-[15px] text-slate-300">{item}</p>
        <p className="text-right text-xl font-semibold tabular-nums text-white">{price}</p>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-4 text-[13px] text-slate-400">
        {details ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setOpen((prev) => !prev)}
            className="-ml-1 inline-flex min-h-[36px] items-center gap-1 rounded-md px-1 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            Price details
            <ChevronDownIcon
              aria-hidden
              className={`h-4 w-4 transition-transform duration-200 motion-reduce:transition-none ${
                open ? 'rotate-180' : ''
              }`}
            />
          </button>
        ) : (
          <span />
        )}
        {priceNote && <p className="text-right tabular-nums">{priceNote}</p>}
      </div>
      <AnimatePresence initial={false}>
        {details && open && (
          <motion.div
            id={detailsId}
            key="details"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.32, 0.72, 0, 1] }}
            className="overflow-hidden"
          >
            <div className="border-t border-white/10 pb-1 pt-3 text-[13px] leading-relaxed text-slate-300">
              {details}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="mt-4">
        {error && (
          <p
            role="alert"
            data-testid="onboarding-pay-error"
            className="mb-3 text-sm leading-relaxed text-rose-300"
          >
            {error}
          </p>
        )}
        <FlowButton
          id={buttonId}
          onClick={onPay}
          pending={pending}
          pendingLabel={pendingLabel}
          disabled={disabled}
        >
          {actionLabel}
        </FlowButton>
      </div>
      {note && <p className="mt-3 text-center text-[13px] text-slate-400">{note}</p>}
      <LegalLine className="mt-2" />
    </section>
  )
}
