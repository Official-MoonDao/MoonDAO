const LONGEST = 90

/** A submission's title. Older ones have none, so they go by how their description starts. */
export function cardTitle({ title, description }: { title: string; description: string }): string {
  if (title.trim()) return title.trim()
  const text = description.replace(/\s+/g, ' ').trim()
  if (text.length <= LONGEST) return text
  return `${text.slice(0, LONGEST).replace(/\s+\S*$/, '')}…`
}
