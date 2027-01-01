import { ChevronDownIcon } from '@heroicons/react/20/solid'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { TeamProfileDraft, TeamProfileField } from '@/lib/onboarding/teamProfile'
import type { TeamFieldError } from '@/lib/onboarding/useTeamCheckout'
import { SwitchTrack } from '@/components/citizen/SettingSwitch'
import form from '@/components/layout/Form.module.css'
import FlowField from './flow/FlowField'
import flow from './flow/Flow.module.css'

type TeamDetailsProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  form: TeamProfileDraft
  setField: <K extends TeamProfileField | 'view'>(field: K, value: TeamProfileDraft[K]) => void
  fieldError: TeamFieldError | null
  locked?: boolean
}

/** Everything about a team that can wait until after it exists. */
export default function TeamDetails({
  open,
  onOpenChange,
  form: values,
  setField,
  fieldError,
  locked = false,
}: TeamDetailsProps) {
  const reduceMotion = useReducedMotion()
  const errorFor = (field: TeamProfileField) =>
    fieldError?.field === field ? fieldError.message : null
  const link = {
    type: 'text',
    inputMode: 'url' as const,
    autoCapitalize: 'none',
    autoCorrect: 'off',
    spellCheck: false,
    maxLength: 300,
  }
  const isListed = values.view === 'public'
  const descriptionError = errorFor('description')

  return (
    <div className={flow.optional}>
      <button
        type="button"
        id="team-details-toggle"
        aria-expanded={open}
        aria-controls="team-details"
        onClick={() => onOpenChange(!open)}
        className={flow.toggle}
      >
        <span>
          Add details <span>(optional)</span>
        </span>
        <ChevronDownIcon aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="team-details"
            key="details"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.32, 0.72, 0, 1] }}
            className="overflow-hidden"
          >
            <fieldset disabled={locked} className={flow.optionalFields}>
              <p className={flow.text}>You can change all of this later.</p>
              <div>
                <label htmlFor="team-description-input" className={form.label}>
                  Short bio
                </label>
                <textarea
                  id="team-description-input"
                  rows={3}
                  maxLength={1000}
                  placeholder="What your team is building"
                  value={values.description}
                  aria-invalid={descriptionError ? true : undefined}
                  aria-describedby={descriptionError ? 'team-description-error' : undefined}
                  onChange={(event) => setField('description', event.target.value)}
                  className={`${form.field} block`}
                />
                {descriptionError && (
                  <p id="team-description-error" role="alert" className={form.error}>
                    {descriptionError}
                  </p>
                )}
              </div>
              <FlowField
                {...link}
                id="team-website-input"
                label="Website"
                autoComplete="url"
                placeholder="example.com"
                value={values.website}
                error={errorFor('website')}
                onChange={(event) => setField('website', event.target.value)}
              />
              <FlowField
                {...link}
                id="team-twitter-input"
                label="X"
                placeholder="@yourteam"
                value={values.twitter}
                error={errorFor('twitter')}
                onChange={(event) => setField('twitter', event.target.value)}
              />
              <FlowField
                {...link}
                id="team-comms-input"
                label="Discord"
                placeholder="discord.gg/yourteam"
                value={values.communications}
                error={errorFor('communications')}
                onChange={(event) => setField('communications', event.target.value)}
              />
              <button
                type="button"
                id="team-visibility-toggle"
                role="switch"
                aria-checked={isListed}
                onClick={() => setField('view', isListed ? 'private' : 'public')}
                className={flow.switchRow}
              >
                Show in the team directory
                <SwitchTrack on={isListed} />
              </button>
            </fieldset>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
