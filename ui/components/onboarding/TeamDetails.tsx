import { ChevronDownIcon } from '@heroicons/react/20/solid'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { TeamProfileDraft, TeamProfileField } from '@/lib/onboarding/teamProfile'
import type { TeamFieldError } from '@/lib/onboarding/useTeamCheckout'
import FlowField from './flow/FlowField'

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
  form,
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
  const isListed = form.view === 'public'
  const descriptionError = errorFor('description')

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03]">
      <button
        type="button"
        id="team-details-toggle"
        aria-expanded={open}
        aria-controls="team-details"
        onClick={() => onOpenChange(!open)}
        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-4 text-left text-[15px] text-slate-200 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        <span>
          Add details <span className="text-slate-400">(optional)</span>
        </span>
        <ChevronDownIcon
          aria-hidden
          className={`h-5 w-5 text-slate-400 transition-transform duration-200 motion-reduce:transition-none ${
            open ? 'rotate-180' : ''
          }`}
        />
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
            <fieldset disabled={locked} className="space-y-4 px-4 pb-4 pt-1">
              <p className="text-[13px] text-slate-400">You can change all of this later.</p>
              <div>
                <label
                  htmlFor="team-description-input"
                  className="mb-1.5 block text-sm font-medium text-slate-200"
                >
                  Short bio
                </label>
                <textarea
                  id="team-description-input"
                  rows={3}
                  maxLength={1000}
                  placeholder="What your team is building"
                  value={form.description}
                  aria-invalid={descriptionError ? true : undefined}
                  aria-describedby={descriptionError ? 'team-description-error' : undefined}
                  onChange={(event) => setField('description', event.target.value)}
                  className="block w-full resize-none rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 text-base text-white placeholder:text-slate-500 transition-colors duration-150 hover:border-white/25 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 disabled:opacity-60"
                />
                {descriptionError && (
                  <p
                    id="team-description-error"
                    role="alert"
                    className="mt-1.5 text-[13px] text-rose-300"
                  >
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
                value={form.website}
                error={errorFor('website')}
                onChange={(event) => setField('website', event.target.value)}
              />
              <FlowField
                {...link}
                id="team-twitter-input"
                label="X"
                placeholder="@yourteam"
                value={form.twitter}
                error={errorFor('twitter')}
                onChange={(event) => setField('twitter', event.target.value)}
              />
              <FlowField
                {...link}
                id="team-comms-input"
                label="Discord"
                placeholder="discord.gg/yourteam"
                value={form.communications}
                error={errorFor('communications')}
                onChange={(event) => setField('communications', event.target.value)}
              />
              <button
                type="button"
                id="team-visibility-toggle"
                role="switch"
                aria-checked={isListed}
                onClick={() => setField('view', isListed ? 'private' : 'public')}
                className="flex min-h-[44px] w-full items-center justify-between gap-4 rounded-lg text-left text-sm font-medium text-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-60"
              >
                Show in the team directory
                <span
                  aria-hidden
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${
                    isListed ? 'bg-indigo-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform duration-200 motion-reduce:transition-none ${
                      isListed ? 'translate-x-5' : ''
                    }`}
                  />
                </span>
              </button>
            </fieldset>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
