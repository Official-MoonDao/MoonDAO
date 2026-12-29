import { analyticsDefault, normalizeGeoCountry } from '@/lib/geo/countryCode'

describe('analytics default by country', () => {
  it('normalizes edge country codes', () => {
    expect(normalizeGeoCountry('us')).to.equal('US')
    expect(normalizeGeoCountry(' US, US ')).to.equal('US')
    expect(normalizeGeoCountry('USA')).to.equal('US')
    expect(normalizeGeoCountry('United States')).to.equal('US')
    expect(normalizeGeoCountry('XX')).to.equal(null)
    expect(normalizeGeoCountry('T1')).to.equal(null)
    expect(normalizeGeoCountry('')).to.equal(null)
    expect(normalizeGeoCountry(null)).to.equal(null)
    expect(normalizeGeoCountry('not-a-country')).to.equal(null)
  })

  it('is on for the US and its territories', () => {
    for (const code of ['US', 'us', 'USA', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM']) {
      expect(analyticsDefault(code)).to.equal('on')
    }
  })

  it('is off everywhere else', () => {
    expect(analyticsDefault('GB')).to.equal('off')
    expect(analyticsDefault('DE')).to.equal('off')
    expect(analyticsDefault('CA')).to.equal('off')
  })

  it('is unknown when the country is', () => {
    expect(analyticsDefault(null)).to.equal('unknown')
    expect(analyticsDefault(undefined)).to.equal('unknown')
    expect(analyticsDefault('XX')).to.equal('unknown')
    expect(analyticsDefault('T1')).to.equal('unknown')
  })
})
