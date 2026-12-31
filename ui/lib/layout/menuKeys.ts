const ITEMS = 'a[href], button:not([disabled])'

/** Moves focus through an open menu with the arrow keys, Home and End. True when it did. */
export function moveMenuFocus(menu: HTMLElement | null, key: string): boolean {
  if (!menu || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return false
  const items = Array.from(menu.querySelectorAll<HTMLElement>(ITEMS))
  if (!items.length) return false
  const last = items.length - 1
  const at = items.indexOf(document.activeElement as HTMLElement)
  const next =
    key === 'Home' || (key === 'ArrowDown' && at === last)
      ? 0
      : key === 'End' || (key === 'ArrowUp' && at <= 0)
      ? last
      : at + (key === 'ArrowDown' ? 1 : -1)
  items[next].focus()
  return true
}
