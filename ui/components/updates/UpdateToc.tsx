import { useEffect, useState } from 'react'
import styles from './Article.module.css'

type Heading = { id: string; text: string }

/** A heading counts as reached once it is this close to the top of the window. */
const REACHED = 140

/**
 * Reads the rendered `h2[id]`s so the links always match the ids rehype-slug
 * produced, then tracks the section nearest the top of the viewport.
 */
export default function UpdateToc({ articleId }: { articleId: string }) {
  const [headings, setHeadings] = useState<Heading[]>([])
  const [active, setActive] = useState<string | null>(null)

  useEffect(() => {
    const root = document.getElementById(articleId)
    if (!root) return
    const nodes = Array.from(root.querySelectorAll<HTMLHeadingElement>('h2[id]'))
    setHeadings(nodes.map((n) => ({ id: n.id, text: n.textContent || '' })))

    function onScroll() {
      // A short last section never gets near the top, so the end of the page counts as reaching it.
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
      const reached = atEnd ? nodes : nodes.filter((n) => n.getBoundingClientRect().top <= REACHED)
      setActive((reached[reached.length - 1] ?? nodes[0])?.id ?? null)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [articleId])

  if (headings.length === 0) return null

  return (
    <nav aria-label="On this page" className={styles.toc}>
      <h2>On this page</h2>
      <ol>
        {headings.map((h) => (
          <li key={h.id}>
            <a href={`#${h.id}`} aria-current={h.id === active ? 'true' : undefined}>
              {h.text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}
