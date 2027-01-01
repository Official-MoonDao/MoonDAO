import Link from 'next/link'
import type { ReactNode } from 'react'
import type { CtaSpec, GraphicSpec, ScreensSpec, TimelineSpec } from '@/lib/updates/blocks'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Figure from './Figure'
import styles from './Blocks.module.css'

function SmartLink({
  href,
  children,
  ...props
}: {
  href: string
  className?: string
  children: ReactNode
  'aria-label'?: string
  'data-second'?: boolean
}) {
  if (href.startsWith('/') && !href.startsWith('//')) {
    return (
      <Link href={href} {...props}>
        {children}
      </Link>
    )
  }
  return (
    <a
      href={href}
      {...(href.startsWith('#') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
      {...props}
    >
      {children}
    </a>
  )
}

function Screen({ item }: { item: ScreensSpec['items'][number] }) {
  const picture = <img src={item.src} alt={item.alt} loading="lazy" />
  return (
    <div>
      {item.href ? (
        <SmartLink
          href={item.href}
          className={styles.shot}
          aria-label={`Open ${item.url || item.alt}`}
        >
          {picture}
        </SmartLink>
      ) : (
        <div className={styles.shot}>{picture}</div>
      )}
      {item.caption && <p className={styles.caption}>{item.caption}</p>}
      {item.url &&
        (item.href ? (
          <SmartLink href={item.href} className={styles.address}>
            {item.url}
          </SmartLink>
        ) : (
          <span className={styles.address}>{item.url}</span>
        ))}
    </div>
  )
}

export function Screens({ spec }: { spec: ScreensSpec }) {
  return (
    <Figure figure={spec.figure} title={spec.title} subtitle={spec.subtitle} source={spec.source}>
      <div className={styles.screens} data-pair={spec.columns === 2 && spec.items.length > 1}>
        {spec.items.map((item) => (
          <Screen key={item.src} item={item} />
        ))}
      </div>
    </Figure>
  )
}

export function Cta({ spec }: { spec: CtaSpec }) {
  return (
    <section className={styles.cta}>
      {spec.eyebrow && <p className={styles.eyebrow}>{spec.eyebrow}</p>}
      <p className={`${home.title} ${styles.ctaTitle}`}>{spec.title}</p>
      {spec.body && <p className={styles.ctaBody}>{spec.body}</p>}
      {spec.image && (
        <SmartLink
          href={spec.actions[0].href}
          className={styles.ctaPicture}
          aria-label={spec.actions[0].label}
        >
          <img src={spec.image.src} alt={spec.image.alt} loading="lazy" />
        </SmartLink>
      )}
      {spec.points && spec.points.length > 0 && (
        <ul className={styles.points}>
          {spec.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      )}
      <div className={styles.actions}>
        {spec.actions.map((action) => (
          <SmartLink
            key={action.href}
            href={action.href}
            className={action.primary ? home.button : home.ghost}
            data-second={action.primary ? undefined : true}
          >
            {action.label}
          </SmartLink>
        ))}
      </div>
      {spec.note && <p className={styles.note}>{spec.note}</p>}
    </section>
  )
}

export function Timeline({ spec }: { spec: TimelineSpec }) {
  return (
    <Figure figure={spec.figure} title={spec.title} subtitle={spec.subtitle} source={spec.source}>
      <ol className={styles.timeline}>
        {spec.items.map((item, i) => {
          const status = item.status || 'done'
          const next = spec.items[i + 1]
          return (
            <li
              key={`${item.date}-${item.title}`}
              data-status={status}
              data-open={status !== 'done' || next?.status === 'next'}
            >
              <p className={styles.date}>
                {item.date}
                {status === 'now' && <strong> (now)</strong>}
              </p>
              <p className={styles.event}>{item.title}</p>
              {item.body && <p className={styles.eventText}>{item.body}</p>}
            </li>
          )
        })}
      </ol>
    </Figure>
  )
}

export function Graphic({ spec }: { spec: GraphicSpec }) {
  const picture = <img src={spec.src} alt={spec.alt} loading="lazy" />
  return (
    <Figure figure={spec.figure} title={spec.title} subtitle={spec.subtitle} source={spec.source}>
      <div className={styles.graphic}>
        {spec.narrow ? (
          <picture>
            <source media="(max-width: 639px)" srcSet={spec.narrow} />
            {picture}
          </picture>
        ) : (
          picture
        )}
      </div>
    </Figure>
  )
}
