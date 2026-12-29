import { useMemo, useState } from 'react'
import { ISO_COUNTRY_CODES } from '@/lib/geo/countryCodes'
import FlowButton from './flow/FlowButton'
import FlowHeading from './flow/FlowHeading'
import OnboardingShell from './flow/OnboardingShell'

type CountryStepProps = {
  onSelect: (country: string) => void
  onClose: () => void
}

/** Shown only when we could not tell where a visitor is signing up from. */
export default function CountryStep({ onSelect, onClose }: CountryStepProps) {
  const [country, setCountry] = useState('')
  const options = useMemo(() => {
    const names = new Intl.DisplayNames(['en'], { type: 'region' })
    return ISO_COUNTRY_CODES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) =>
      a.name.localeCompare(b.name)
    )
  }, [])

  return (
    <OnboardingShell onClose={onClose}>
      <form
        data-testid="country-step"
        onSubmit={(event) => {
          event.preventDefault()
          if (country) onSelect(country)
        }}
      >
        <FlowHeading title="Which country do you live in?">
          We couldn’t detect it. Privacy rules differ by country, so we need it to set up your
          citizenship correctly.
        </FlowHeading>
        <label htmlFor="signup-country" className="sr-only">
          Country
        </label>
        <select
          id="signup-country"
          value={country}
          onChange={(event) => setCountry(event.target.value)}
          className="h-12 w-full rounded-xl border border-white/15 bg-[#0b0d14] px-4 text-base text-white focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
        >
          <option value="">Select a country</option>
          {options.map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
        <FlowButton type="submit" id="signup-country-continue" disabled={!country} className="mt-4">
          Continue
        </FlowButton>
      </form>
    </OnboardingShell>
  )
}
