import type { Redis } from "@upstash/redis";
import { applyGm, type GmRecord } from "./streak";

/** Shared with ui/lib/discord/gmStreak.ts, which serves /gm-streak and /gm-leaderboard. */
export const GM_KEYS = {
  user: (userId: string) => `gm:user:${userId}`,
  counted: (day: string, userId: string) => `gm:counted:${day}:${userId}`,
  streaks: "gm:streaks",
};

const COUNTED_TTL_SEC = 60 * 60 * 48;

function parseRecord(raw: Record<string, unknown> | null): GmRecord | null {
  if (!raw || raw.last == null) return null;
  return {
    streak: Number(raw.streak) || 0,
    best: Number(raw.best) || 0,
    last: String(raw.last),
    total: Number(raw.total) || 0,
  };
}

/** Counts at most one gm per user per UTC day. Returns null if already counted. */
export async function recordGm(
  redis: Redis,
  userId: string,
  today: string
): Promise<GmRecord | null> {
  const fresh = await redis.set(GM_KEYS.counted(today, userId), 1, {
    nx: true,
    ex: COUNTED_TTL_SEC,
  });
  if (fresh !== "OK") return null;

  const prev = parseRecord(
    await redis.hgetall<Record<string, unknown>>(GM_KEYS.user(userId))
  );
  const next = applyGm(prev, today);
  if (!next) return null;

  await redis.hset(GM_KEYS.user(userId), { ...next });
  await redis.zadd(GM_KEYS.streaks, { score: next.streak, member: userId });
  return next;
}
