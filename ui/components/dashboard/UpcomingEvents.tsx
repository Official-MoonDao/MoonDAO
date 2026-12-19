import { CalendarDaysIcon } from '@heroicons/react/24/outline'
import type { LumaCalendarEvent } from '@/lib/townhall/luma'

const CALENDAR_URL = 'https://lu.ma/moondao'

function dayParts(iso: string): { month: string; day: string; time: string } {
  const date = new Date(iso)
  return {
    month: date.toLocaleDateString(undefined, { month: 'short' }),
    day: date.toLocaleDateString(undefined, { day: 'numeric' }),
    time: date.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' }),
  }
}

/**
 * The next few events from the community calendar as plain links, so they
 * show on phones too (the old embedded calendar was desktop-only).
 */
export default function UpcomingEvents({ events }: { events: LumaCalendarEvent[] }) {
  return (
    <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-4 flex-1">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h3 className="font-bold text-white text-lg flex items-center gap-2">
          <CalendarDaysIcon className="w-5 h-5 text-pink-400" />
          Upcoming events
        </h3>
        <a
          href={CALENDAR_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center px-3 py-1.5 text-xs font-semibold rounded-lg border bg-pink-500/10 hover:bg-pink-500/20 text-pink-200 border-pink-400/20 whitespace-nowrap transition-colors"
        >
          All →
        </a>
      </div>
      {events.length === 0 ? (
        <p className="text-white/50 text-sm">
          Nothing on the calendar right now.{' '}
          <a href={CALENDAR_URL} target="_blank" rel="noreferrer" className="text-pink-300 hover:underline">
            Subscribe to hear about the next one.
          </a>
        </p>
      ) : (
        <ul className="space-y-2">
          {events.map((event) => {
            const { month, day, time } = dayParts(event.startAt)
            return (
              <li key={event.id}>
                <a
                  href={event.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-center gap-3 p-2 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/5 hover:border-white/15 transition-colors"
                >
                  <span className="w-11 h-11 rounded-lg bg-gradient-to-br from-pink-500 to-rose-600 flex flex-col items-center justify-center flex-shrink-0 leading-none">
                    <span className="text-[9px] font-semibold uppercase text-white/80">{month}</span>
                    <span className="text-base font-bold text-white">{day}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-white text-xs font-semibold leading-snug line-clamp-2">
                      {event.name}
                    </span>
                    <span className="block text-white/50 text-[10px] mt-0.5">
                      {time}
                      {event.guestCount ? ` · ${event.guestCount} going` : ''}
                    </span>
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
