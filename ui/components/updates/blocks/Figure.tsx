import type { ReactNode } from 'react'
import styles from './Blocks.module.css'

export type LegendItem = {
  name: string
  color?: string
  shape?: 'dot' | 'tick' | 'square' | 'dash'
}

function LegendMark({ color, shape = 'dot' }: Pick<LegendItem, 'color' | 'shape'>) {
  const style =
    shape === 'dash' ? { borderColor: color } : shape === 'tick' ? undefined : { background: color }
  return <span aria-hidden className={styles[shape]} style={style} />
}

/** Title, legend and source around a chart, a table or a picture. */
export default function Figure({
  figure,
  title,
  subtitle,
  source,
  legend,
  children,
}: {
  figure?: string
  title?: string
  subtitle?: string
  source?: string
  legend?: LegendItem[]
  children: ReactNode
}) {
  return (
    <figure className={styles.figure}>
      {figure && <p className={styles.number}>{figure}</p>}
      {title && <p className={styles.title}>{title}</p>}
      {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      {legend && legend.length > 0 && (
        <ul className={styles.legend}>
          {legend.map((item) => (
            <li key={item.name}>
              <LegendMark color={item.color} shape={item.shape} />
              {item.name}
            </li>
          ))}
        </ul>
      )}
      <div className={styles.content}>{children}</div>
      {source && <figcaption className={styles.source}>{source}</figcaption>}
    </figure>
  )
}
