export type MatchupKey = 'left' | 'right' | 'neither' | 'skip'

const KEYS: Record<string, MatchupKey> = {
  arrowleft: 'left',
  arrowright: 'right',
  n: 'neither',
  s: 'skip',
}

type KeyPress = Pick<
  KeyboardEvent,
  'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'repeat'
>

/**
 * What a key press means on the comparison page. Browser shortcuts (Ctrl+S, Cmd+N, Alt+Left) and
 * a key held down mean nothing, because every pick counts toward someone's rewards.
 */
export function matchupKey(press: KeyPress): MatchupKey | null {
  if (press.ctrlKey || press.metaKey || press.altKey || press.shiftKey || press.repeat) return null
  return KEYS[press.key.toLowerCase()] ?? null
}
