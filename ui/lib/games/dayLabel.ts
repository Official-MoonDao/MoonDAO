import { missionDateLabel } from '@/lib/touchdown/mission'

/** The day a map or its weather belongs to, such as "December 31". Days change at midnight UTC. */
export function dayLabel(mission: number): string {
  return longDay(missionDateLabel(mission))
}

/** "2026-12-31" as "December 31". */
export function longDay(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
}
