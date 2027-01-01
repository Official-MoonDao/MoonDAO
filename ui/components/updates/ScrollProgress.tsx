import { useEffect, useRef } from 'react'
import styles from './Article.module.css'

/** A line along the top of the window that grows as the reader moves down the page. */
export default function ScrollProgress() {
  const line = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const update = () => {
      const room = document.documentElement.scrollHeight - window.innerHeight
      const read = room > 0 ? Math.min(1, Math.max(0, window.scrollY / room)) : 0
      if (line.current) line.current.style.transform = `scaleX(${read})`
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  return <div ref={line} className={styles.progress} aria-hidden />
}
