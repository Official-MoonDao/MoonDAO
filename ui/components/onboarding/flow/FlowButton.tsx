import { ButtonHTMLAttributes, forwardRef, ReactNode } from 'react'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import Spinner from './Spinner'
import flow from './Flow.module.css'

type FlowButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** `danger` deletes something. `small` sits in a row. `quiet` is underlined words. */
  variant?: 'primary' | 'secondary' | 'danger' | 'small' | 'quiet'
  pending?: boolean
  pendingLabel?: ReactNode
  icon?: ReactNode
}

const VARIANTS = {
  primary: `${home.button} ${flow.fill}`,
  secondary: `${home.ghost} ${flow.fill}`,
  danger: `${home.button} ${flow.fill} ${flow.danger}`,
  small: form.small,
  quiet: `${form.quiet} ${flow.quiet}`,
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
      className={`${VARIANTS[variant]} ${
        pending ? flow.busy : disabled ? flow.off : ''
      } ${className}`}
      {...rest}
    >
      {pending ? <Spinner /> : icon}
      <span>{pending && pendingLabel ? pendingLabel : children}</span>
    </button>
  )
})

export default FlowButton
