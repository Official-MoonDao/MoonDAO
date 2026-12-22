import { ButtonHTMLAttributes, forwardRef, ReactNode } from 'react'
import Spinner from './Spinner'

type FlowButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'quiet'
  pending?: boolean
  pendingLabel?: ReactNode
  icon?: ReactNode
}

const VARIANTS = {
  primary:
    'min-h-[48px] w-full rounded-xl bg-white px-5 text-[15px] font-semibold text-black hover:bg-slate-200',
  secondary:
    'min-h-[48px] w-full rounded-xl border border-white/15 bg-white/[0.04] px-5 text-[15px] font-medium text-white hover:border-white/30 hover:bg-white/[0.08]',
  quiet:
    'min-h-[44px] rounded-lg px-3 text-sm font-medium text-slate-300 hover:text-white',
}

/**
 * The one button used across onboarding. `pending` keeps the button the same
 * size and announces itself, so a tap always has a visible answer.
 */
const FlowButton = forwardRef<HTMLButtonElement, FlowButtonProps>(function FlowButton(
  {
    variant = 'primary',
    pending = false,
    pendingLabel,
    icon,
    disabled,
    className = '',
    children,
    type = 'button',
    ...rest
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={`relative inline-flex select-none items-center justify-center gap-2.5 transition-[background-color,border-color,color,transform,opacity] duration-150 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-black active:scale-[0.985] motion-reduce:active:scale-100 ${
        pending ? 'cursor-progress' : 'disabled:cursor-not-allowed disabled:opacity-40'
      } ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {pending ? <Spinner /> : icon}
      <span>{pending && pendingLabel ? pendingLabel : children}</span>
    </button>
  )
})

export default FlowButton
