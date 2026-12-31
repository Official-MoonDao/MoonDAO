import { ReactNode } from 'react'
import home from '@/components/home/citizen/CitizenHome.module.css'
import flow from './Flow.module.css'

type FlowHeadingProps = {
  title: string
  children?: ReactNode
  /** Announces a change of the line under the title. */
  live?: boolean
}

export default function FlowHeading({ title, children, live = false }: FlowHeadingProps) {
  return (
    <div className={flow.heading}>
      <h1 className={home.title}>{title}</h1>
      {children && (
        <div className={flow.sub} aria-live={live ? 'polite' : undefined}>
          {children}
        </div>
      )}
    </div>
  )
}
