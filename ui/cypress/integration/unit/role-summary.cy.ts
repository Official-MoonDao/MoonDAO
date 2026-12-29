import { openRoles, toRoleSummary } from '@/lib/jobs/roleSummary'

const NOW = 1_800_000_000
const DAY = 86_400

const job = (over: Record<string, unknown> = {}): any => ({
  id: 1,
  teamId: 9,
  title: ' Executive Director ',
  endTime: NOW + 10 * DAY,
  contactInfo: 'https://apply.example',
  metadata: '',
  ...over,
})

describe('role summaries', () => {
  it('lists commitment, place and pay, and never how to apply', () => {
    const role = toRoleSummary(
      job({
        metadata: JSON.stringify({
          commitment: 'Full-time',
          location: 'Remote',
          compensation: '$1',
        }),
      })
    )
    expect(role.title).to.equal('Executive Director')
    expect(role.details).to.deep.equal(['Full-time', 'Remote', '$1'])
    expect(JSON.stringify(role)).not.to.contain('apply.example')
  })

  it('has a null deadline when the post never ends, so it can be sent as page props', () => {
    expect(toRoleSummary(job({ endTime: 0 })).deadline).to.equal(null)
  })

  it('leaves out expired posts and roles whose own deadline has passed', () => {
    const roles = openRoles(
      [
        job({ id: 1 }),
        job({ id: 2, endTime: NOW - DAY }),
        job({ id: 3, metadata: JSON.stringify({ deadline: NOW - DAY }) }),
        job({ id: 4, endTime: 0 }),
      ],
      NOW
    )
    expect(roles.map(({ id }) => id)).to.deep.equal([1, 4])
  })
})
