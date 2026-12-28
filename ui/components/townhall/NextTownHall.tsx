import { useEffect, useState } from 'react'
import { generateGoogleCalendarUrl, generateICalUrl } from '@/lib/townhall/luma'
import { nextTownHall, timeUntil } from '@/lib/townhall/schedule'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './TownHall.module.css'

const YOUTUBE = 'https://www.youtube.com/@officialmoondao'
const LUMA = 'https://lu.ma/moondao'
const WATCH = [
  { label: 'YouTube', href: YOUTUBE },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/company/moondao' },
  { label: 'X', href: 'https://x.com/OfficialMoonDAO' },
  {
    label: 'Discord',
    href: 'https://discord.com/channels/914720248140279868/917498630510878821',
  },
]

const newTab = { target: '_blank', rel: 'noopener noreferrer' }

const time = (date: Date, timeZone?: string) =>
  date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
    timeZoneName: 'short',
  })

/** `builtAt` is the server's clock, so the first render matches in the browser. */
export default function NextTownHall({ builtAt }: { builtAt: number }) {
  const [now, setNow] = useState(builtAt)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    setMounted(true)
    const interval = setInterval(tick, 15000)
    return () => clearInterval(interval)
  }, [])

  const { start, end, live } = nextTownHall(now)
  const central = time(start, 'America/Chicago')
  const local = mounted ? time(start) : central
  const event = {
    title: 'MoonDAO Town Hall',
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    description: [
      'MoonDAO’s weekly call: proposals, project updates and questions from the chat.',
      '',
      ...WATCH.map(({ label, href }) => `${label}: ${href}`),
      `Luma: ${LUMA}`,
    ].join('\n'),
    location: YOUTUBE,
    timeZone: 'America/Chicago',
  }

  return (
    <section className={styles.next} aria-label={live ? 'Live now' : 'Next Town Hall'}>
      <div>
        <h2 className={home.title}>
          {live
            ? 'Live now'
            : `Next call: ${start.toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                timeZone: 'America/Chicago',
              })}`}
        </h2>
        <p className={styles.when}>
          {central}
          {local !== central && ` (${local} for you)`}
          {mounted && !live && <>. Starts in {timeUntil(start.getTime() - now)}</>}
        </p>
        <p className={styles.watch}>
          Watch on{' '}
          {WATCH.map(({ label, href }, i) => (
            <span key={label}>
              {i > 0 && (i === WATCH.length - 1 ? ' or ' : ', ')}
              <a href={href} {...newTab}>
                {label}
              </a>
            </span>
          ))}
          . Ask questions in the chat.
        </p>
      </div>
      <div className={styles.actions}>
        {live ? (
          <a href={`${YOUTUBE}/live`} className={home.button} {...newTab}>
            Watch live
          </a>
        ) : (
          <>
            <a href={generateGoogleCalendarUrl(event)} className={home.ghost} {...newTab}>
              Add to Google Calendar
            </a>
            <a
              href={generateICalUrl(event)}
              download="moondao-townhall.ics"
              className={home.ghost}
              suppressHydrationWarning
            >
              Apple or Outlook
            </a>
          </>
        )}
        <a href={LUMA} className={home.link} {...newTab}>
          See it on Luma
        </a>
      </div>
    </section>
  )
}
