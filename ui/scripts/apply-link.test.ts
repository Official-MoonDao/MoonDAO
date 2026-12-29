import { expect } from 'chai'
import { applyHref } from '../lib/jobs/applyLink'

describe('apply links', () => {
  it('opens a web page or an email', () => {
    expect(applyHref(' https://jobs.example/1 ')).to.equal('https://jobs.example/1')
    expect(applyHref('jobs.example/1')).to.equal('https://jobs.example/1')
    expect(applyHref('hr@jobs.example')).to.equal('mailto:hr@jobs.example')
    expect(applyHref('mailto:hr@jobs.example?subject=Role')).to.equal(
      'mailto:hr@jobs.example?subject=Role'
    )
  })

  it('ignores anything else', () => {
    for (const stored of ['', 'Ask on Discord', 'javascript:alert(1)//a@b.co', null, 4]) {
      expect(applyHref(stored), String(stored)).to.equal('')
    }
  })
})
