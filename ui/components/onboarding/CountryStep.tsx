import { useMemo, useState } from 'react'
import { ISO_COUNTRY_CODES } from '@/lib/geo/countryCodes'
import Container from '../layout/Container'
import ContentLayout from '../layout/ContentLayout'

/** Shown only when we could not tell where a visitor is signing up from. */
export default function CountryStep({ onSelect }: { onSelect: (country: string) => void }) {
  const [country, setCountry] = useState('')
  const options = useMemo(() => {
    const names = new Intl.DisplayNames(['en'], { type: 'region' })
    return ISO_COUNTRY_CODES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) =>
      a.name.localeCompare(b.name)
    )
  }, [])

  return (
    <Container>
      <ContentLayout isProfile mode="compact" popOverEffect={false}>
        <div className="mx-auto mt-8 w-full max-w-[600px] rounded-2xl border border-white/[0.08] bg-gradient-to-b from-slate-800/40 to-slate-900/60 p-5 sm:p-8">
          <h1 className="mb-2 font-heading text-2xl font-semibold text-white">
            Which country do you live in?
          </h1>
          <p className="mb-5 text-sm leading-relaxed text-slate-400">
            We couldn&apos;t detect it. Privacy rules differ by country, so we need it to set up
            your citizenship correctly.
          </p>
          <label htmlFor="signup-country" className="sr-only">
            Country
          </label>
          <select
            id="signup-country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            className="mb-4 w-full rounded-xl border border-white/[0.1] bg-slate-900 px-3 py-3 text-white focus:border-indigo-500/50 focus:outline-none"
          >
            <option value="">Select a country</option>
            {options.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
          <button
            type="button"
            id="signup-country-continue"
            disabled={!country}
            onClick={() => onSelect(country)}
            className="gradient-2 w-full rounded-2xl py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Continue
          </button>
        </div>
      </ContentLayout>
    </Container>
  )
}
