// Server-only: reads the announcements channel with the bot's token.
export const ANNOUNCEMENTS_CHANNEL_ID = '914976122855374958'

type Media = { url?: string }

export type DiscordMessage = {
  id: string
  channel_id: string
  timestamp: string
  content?: string
  author?: { id: string; username?: string; global_name?: string | null; avatar?: string | null }
  mentions?: { id: string; username?: string; global_name?: string }[]
  attachments?: { url?: string; content_type?: string }[]
  embeds?: {
    title?: string
    description?: string
    url?: string
    image?: Media
    thumbnail?: Media
  }[]
}

export async function fetchAnnouncements(limit: number): Promise<DiscordMessage[]> {
  const response = await fetch(
    `https://discord.com/api/v10/channels/${ANNOUNCEMENTS_CHANNEL_ID}/messages?limit=${limit}`,
    {
      headers: { Authorization: `Bot ${process.env.DISCORD_BOT_TOKEN}` },
      signal: AbortSignal.timeout(8000),
    }
  )
  if (!response.ok) throw new Error(`Discord returned ${response.status}`)
  return response.json()
}
