/**
 * True when a key press belongs to the control that has focus: typing in a
 * field, or Space and Enter on a button, a link or a fold. The games listen on
 * the whole window, so without this Space on "Pro" would start a flight.
 */
export function keyBelongsToControl(target: EventTarget | null, code: string): boolean {
  const el = target as HTMLElement | null
  if (!el || typeof el.closest !== 'function') return false
  if (el.isContentEditable || el.closest('input, textarea, select')) return true
  return (code === 'Space' || code === 'Enter') && !!el.closest('button, a[href], summary')
}
