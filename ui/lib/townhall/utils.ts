// Processes HTML content from ConvertKit broadcasts
export function cleanSummaryContent(content: string): string {
  if (!content) return ''

  // Remove style tags and their content
  let cleaned = content.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')

  // Remove script tags and their content
  cleaned = cleaned.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')

  // Remove the h1 tag (Town Hall Summary)
  // This is redundant since the card title already shows this
  cleaned = cleaned.replace(/<h1[^>]*>.*?<\/h1>/gi, '')

  // Remove the auto-generation footer note if present
  cleaned = cleaned.replace(/<p><em>This summary was automatically generated.*?<\/em><\/p>/gi, '')

  // Remove the hr tag if it's at the end (leftover from removed footer)
  cleaned = cleaned.replace(/<hr\s*\/?>\s*$/gi, '')

  // Clean up extra whitespace but preserve intentional spacing
  cleaned = cleaned.trim()

  return cleaned
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
  ndash: '\u2013',
  mdash: '\u2014',
  hellip: '\u2026',
}

/** The words in a piece of HTML, with a space wherever a block ended. */
export function plainText(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(?:br|hr)\b[^>]*>|<\/(?:p|h[1-6]|li|div|blockquote|td|tr)>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(?:#(\d{1,6})|([a-z]+));/gi, (entity, code, name) =>
      code ? String.fromCodePoint(Number(code)) : ENTITIES[name.toLowerCase()] ?? entity
    )
    .replace(/\s+/g, ' ')
    .trim()
}

// Extracts preview text from HTML content
export function getPreviewText(content: string, maxLength: number = 200): string {
  if (!content) return ''

  const textOnly = plainText(content.replace(/<h([1-6])\b[^>]*>[\s\S]*?<\/h\1>/gi, ''))

  if (textOnly.length <= maxLength) {
    return textOnly
  }

  // Find the last space before maxLength to avoid cutting words
  const truncated = textOnly.substring(0, maxLength)
  const lastSpace = truncated.lastIndexOf(' ')

  return lastSpace > 0 ? truncated.substring(0, lastSpace) + '...' : truncated + '...'
}
