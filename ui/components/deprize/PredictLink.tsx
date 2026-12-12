import { deprizeForecastHref } from '@/lib/deprize/competitions'
import { TOUCH } from './detail/primitives'

export default function PredictLink({
  deprizeId,
  chainSlug,
  title,
}: {
  deprizeId: number
  chainSlug: string
  title: string
}) {
  return (
    <a
      href={deprizeForecastHref(deprizeId, chainSlug)}
      className={`mb-2 inline-flex items-center justify-center self-start rounded-full bg-indigo-500/20 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-500/40 focus-visible:ring-2 focus-visible:ring-indigo-300 ${TOUCH}`}
    >
      Predict for free<span className="sr-only">: {title}</span>
    </a>
  )
}
