import Link from 'next/link'
import { ReactNode } from 'react'
import styles from './CitizenHome.module.css'

type Variant = 'primary' | 'ghost' | 'link'

type CitizenButtonProps = {
  href: string
  children: ReactNode
  variant?: Variant
  className?: string
  external?: boolean
  testId?: string
}

export function Arrow({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12h14" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  )
}

export default function CitizenButton({
  href,
  children,
  variant = 'primary',
  className = '',
  external = false,
  testId,
}: CitizenButtonProps) {
  const base =
    variant === 'primary' ? styles.button : variant === 'ghost' ? styles.ghost : styles.link
  const arrowClass = variant === 'link' ? styles.linkArrow : styles.buttonArrow
  return (
    <Link
      href={href}
      className={`${base} ${className}`}
      data-testid={testId}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      <span>{children}</span>
      {variant !== 'ghost' && <Arrow className={arrowClass} />}
    </Link>
  )
}
