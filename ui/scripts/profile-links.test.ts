import { expect } from 'chai'
import { socialLink, webHref } from '../lib/utils/profileLinks'

describe('profile links', () => {
  it('repairs the ways people have stored their X name', () => {
    for (const stored of [
      'https://x.com/moon_dao',
      'https://www.x.com/moon_dao',
      'https://www.twitter.com/moon_dao',
      'https://@moon_dao',
      '@moon_dao',
      'moon_dao',
    ]) {
      expect(socialLink('twitter', stored), stored).to.deep.equal({
        href: 'https://x.com/moon_dao',
        label: 'X',
      })
    }
  })

  it('leaves out links that lead nowhere', () => {
    for (const stored of ['', 'https://', 'https://x.com/', 'two words', null, undefined]) {
      expect(socialLink('twitter', stored), String(stored)).to.equal(null)
    }
    expect(socialLink('linkedin', 'https://linkedin.com/first last')).to.equal(null)
  })

  it('keeps an address from another site, under its own name', () => {
    expect(socialLink('twitter', 'https://bsky.app/profile/someone')).to.deep.equal({
      href: 'https://bsky.app/profile/someone',
      label: 'bsky.app',
    })
    expect(socialLink('linkedin', 'https://bit.ly/abc')?.label).to.equal('bit.ly')
  })

  it('reads an Instagram name with a dot as a name, not a site', () => {
    expect(socialLink('instagram', 'https://first.last')?.href).to.equal(
      'https://www.instagram.com/first.last'
    )
  })

  it('keeps LinkedIn company pages', () => {
    expect(socialLink('linkedin', 'https://ar.linkedin.com/in/someone')?.href).to.equal(
      'https://www.linkedin.com/in/someone'
    )
  })

  it('only links to web pages', () => {
    expect(webHref('moondao.com')).to.equal('https://moondao.com/')
    expect(webHref('http://moondao.com/x')).to.equal('http://moondao.com/x')
    expect(webHref('www.a.org and www.b.com')).to.equal('https://www.a.org/')
    for (const stored of [
      'https://',
      'none',
      'javascript:alert(1)',
      'javascript://x.com/%0aalert(1)',
      'data:text/html,hi',
      'mailto:someone@example.com',
    ]) {
      expect(webHref(stored), stored).to.equal('')
      expect(socialLink('twitter', stored)?.href ?? '', stored).to.not.match(/^(?!https?:)./)
    }
  })
})
