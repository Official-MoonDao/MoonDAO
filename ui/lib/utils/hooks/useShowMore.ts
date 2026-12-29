import { RefObject, useEffect, useState } from 'react'

/**
 * How many items of a list to show. The button that shows more goes away or moves down, so
 * `showMore` puts focus on the first item it added, for people using a keyboard or a screen reader.
 */
export default function useShowMore(list: RefObject<HTMLElement>, initial: number) {
  const [count, setCount] = useState(initial)
  const [from, setFrom] = useState<number | null>(null)

  useEffect(() => {
    if (from === null) return
    list.current?.querySelectorAll('li')[from]?.querySelector<HTMLElement>('a, button')?.focus()
    setFrom(null)
  }, [from, list])

  const showMore = (next: number) => {
    setFrom(count)
    setCount(next)
  }

  return [count, showMore, setCount] as const
}
