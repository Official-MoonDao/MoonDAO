import Link from 'next/link'
import type { ReactNode } from 'react'

const linkClass =
  'text-sm font-semibold text-blue-300 transition-colors hover:text-blue-200 focus-visible:underline'

/** A link that leaves the site when it has to, styled as a panel's way onward. */
export function PanelLink({
  href,
  className = linkClass,
  children,
}: {
  href: string
  className?: string
  children: ReactNode
}) {
  if (href.startsWith('http')) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        {children}
      </a>
    )
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  )
}

/** One idea per panel: a title, a little content, and one link to the full page. */
export default function Panel({
  title,
  link,
  className = '',
  children,
}: {
  title: string
  link?: { href: string; label: string }
  className?: string
  children: ReactNode
}) {
  return (
    <section
      className={`flex min-w-0 flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-5 ${className}`}
    >
      <h2 className="mb-3 text-base font-bold text-white">{title}</h2>
      <div className="min-w-0 flex-1">{children}</div>
      {link && (
        <div className="mt-4">
          <PanelLink href={link.href}>{link.label} →</PanelLink>
        </div>
      )}
    </section>
  )
}
