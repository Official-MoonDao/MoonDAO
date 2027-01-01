import { Redis } from '@upstash/redis'

export function getDiscordCommandRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_URL
  const token = process.env.UPSTASH_REDIS_TOKEN
  if (!url || !token) return null
  return new Redis({ url, token })
}

export function discordGuildThrottleKey(guildId: string): string {
  return `deprize:discord:rl:${guildId}`
}
