import type { CapabilityCriterion } from '@/lib/lunar-atlas/types'
import home from '@/components/home/citizen/CitizenHome.module.css'
import p from './Prize.module.css'

/** What a team has to do to win. The question itself is in the page header. */
export default function DePrizeQuestionCard({
  title,
  description,
  criteria,
}: {
  title?: string
  description?: string
  criteria?: CapabilityCriterion[]
}) {
  const hasCriteria = !!criteria && criteria.length > 0
  if (!description && !hasCriteria) return null
  return (
    <section aria-labelledby="deprize-rules-heading">
      <h2 id="deprize-rules-heading" className={`${home.title} ${p.sectionTitle}`}>
        {title ?? (hasCriteria ? 'What counts as winning' : 'About this prize')}
      </h2>
      {description && <p className={p.sectionNote}>{description}</p>}
      {hasCriteria && (
        <ol className={p.rules}>
          {criteria.map((c, i) => (
            <li key={c.id}>
              <span>{i + 1}</span>
              <div>
                <p>{c.statement}</p>
                {c.threshold && <p>{c.threshold}</p>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
