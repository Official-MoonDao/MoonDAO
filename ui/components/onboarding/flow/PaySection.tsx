import { ChevronDownIcon } from '@heroicons/react/20/solid'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ReactNode, useId, useState } from 'react'
import form from '@/components/layout/Form.module.css'
import FlowButton from './FlowButton'
import LegalLine from './LegalLine'
import flow from './Flow.module.css'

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
    <section aria-label="Payment" className={flow.pay}>
      <div className={flow.priceRow}>
        <p>{item}</p>
        <p className={flow.price}>{price}</p>
      </div>
      <div className={flow.priceRow}>
        {details && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            onClick={() => setOpen((prev) => !prev)}
            className={flow.toggle}
          >
            Price details
            <ChevronDownIcon aria-hidden />
          </button>
        )}
        {priceNote && <p className={flow.priceNote}>{priceNote}</p>}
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
            <div className={`${flow.details} ${flow.text}`}>{details}</div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className={`${flow.tight} pt-4`}>
        {error && (
          <p
            role="alert"
            data-testid="onboarding-pay-error"
            data-tone="bad"
            className={form.notice}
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
        {note && <p className={flow.text}>{note}</p>}
        <LegalLine />
      </div>
    </section>
  )
}
