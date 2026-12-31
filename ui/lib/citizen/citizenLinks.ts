import type { DiscordUser } from '../nance/DiscordUserSearch'

/**
 * The profile page's token id: a number, or the number ending a pretty link
 * (`<name>-<id>`). Null for anything else.
 */
export function citizenIdFromPath(segment: unknown): number | null {
  if (typeof segment !== 'string') return null
  const digits = segment.match(/^(?:.*-)?(\d+)$/)?.[1]
  const id = Number(digits)
  return digits && Number.isSafeInteger(id) ? id : null
}

/** Discord usernames as they are searched for. Older profiles hold `@name` or `name#1234`. */
export function discordUsername(stored: unknown): string {
  if (typeof stored !== 'string') return ''
  return stored.trim().replace(/^@/, '').replace(/#\d+$/, '')
}

/**
 * The search matches any member whose name starts with the text, so only an
 * exact username is this person.
 */
export function discordProfileHref(
  members: { user?: Partial<DiscordUser> }[] | undefined,
  username: string
): string {
  const wanted = username.toLowerCase()
  const match =
    wanted && members?.find(({ user }) => user?.username?.toLowerCase() === wanted)?.user
  return match && match.id ? `https://discord.com/users/${match.id}` : ''
}
