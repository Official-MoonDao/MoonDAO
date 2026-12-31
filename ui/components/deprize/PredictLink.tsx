import { deprizeForecastHref } from '@/lib/deprize/competitions'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { TOUCH } from './detail/primitives'

export default function PredictLink({
  deprizeId,
  chainSlug,
  title,
  quiet = false,
}: {
  deprizeId: number
  chainSlug: string
  title: string
  /** Outlined, for a prize that is not the main one on the page. */
  quiet?: boolean
}) {
  return (
    <a
      href={deprizeForecastHref(deprizeId, chainSlug)}
      className={`${quiet ? home.ghost : home.button} ${TOUCH}`}
    >
      <span>
        Predict for free<span className="sr-only">: {title}</span>
      </span>
    </a>
  )
}
