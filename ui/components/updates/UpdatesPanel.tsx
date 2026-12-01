import type { ReactNode } from 'react'

/**
 * The bordered panel both `/updates` and `/updates/<slug>` sit in. Shared so
 * the index and a post are always exactly the same width. It is borderless
 * on phones, where the page margin is the only gutter.
 */
export default function UpdatesPanel({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={`mx-auto w-full max-w-[1200px] sm:rounded-2xl sm:border sm:border-white/10 sm:bg-gradient-to-br sm:from-gray-900 sm:via-blue-900/30 sm:to-purple-900/20 sm:shadow-2xl sm:backdrop-blur-xl md:mb-[5vw] 2xl:mb-[2vw] ${className}`}
    >
      {children}
    </div>
  )
}
