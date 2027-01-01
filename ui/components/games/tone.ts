/** Marks a live figure as fine, worth watching or dangerous. An empty tone clears it. */
export function setTone(el: HTMLElement, tone: 'good' | 'warn' | 'bad' | '') {
  if (el.dataset.tone !== tone) el.dataset.tone = tone
}
