import { CSSProperties, ElementType, ReactNode, useEffect, useRef } from 'react'
import styles from './CitizenHome.module.css'

type RevealProps = {
  children: ReactNode
  as?: ElementType
  picture?: boolean
  delay?: number
  className?: string
  style?: CSSProperties
  [key: string]: unknown
}

/**
 * Fades its children up once they enter the viewport. Content stays visible
 * without JS or under reduced motion: the hidden state only applies under
 * `html.ch-motion`, set by CitizenHomeMotion.
 */
export default function Reveal({
  children,
  as: Tag = 'div',
  picture = false,
  delay = 0,
  className = '',
  style,
  ...rest
}: RevealProps) {
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    if (typeof IntersectionObserver === 'undefined') {
      node.dataset.shown = 'true'
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            node.dataset.shown = 'true'
            observer.disconnect()
          }
        }
      },
      { rootMargin: '0px 0px -12% 0px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <Tag
      ref={ref}
      className={`${picture ? styles.revealPicture : styles.reveal} ${className}`}
      style={{ ...style, ['--d' as string]: `${delay}ms` }}
      {...rest}
    >
      {children}
    </Tag>
  )
}
