import Link from 'next/link'
import { ReactNode } from 'react'
import { Arrow } from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'

type CtaButtonProps = {
  children: ReactNode
  href: string
  variant?: 'primary' | 'secondary' | 'quiet'
  target?: string
  className?: string
}

const LOOKS = { primary: home.button, secondary: home.ghost, quiet: home.link }

/** The house button as a link, for campaign pages that need a `target`. */
export default function CtaButton({
  children,
  href,
  variant = 'primary',
  target,
  className = '',
}: CtaButtonProps) {
  return (
    <Link
      href={href}
      target={target}
      rel={target === '_blank' ? 'noopener noreferrer' : undefined}
      className={`${LOOKS[variant]} ${className}`}
    >
      <span>{children}</span>
      {variant !== 'secondary' && (
        <Arrow className={variant === 'quiet' ? home.linkArrow : home.buttonArrow} />
      )}
    </Link>
  )
}
