import { countSince, gateStartMs, submissionGate } from '@/lib/contributions/submissionGate'

const START = '2027-01-01T00:00:00Z'
const startMs = new Date(START).getTime()
const day = 24 * 60 * 60 * 1000
const live = startMs + 30 * day
const on = { startsAt: START, freeSubmissions: 1, evaluationsPerSubmission: 10 }

describe('contribution submission gate', () => {
  it('is open to everyone while no go-live date is set', () => {
    const gate = submissionGate({ submissions: 5, evaluations: 0 }, { ...on, startsAt: null }, live)
    expect(gate.allowed).to.equal(true)
  })

  it('is open to everyone before the go-live date', () => {
    expect(gateStartMs(on, startMs - day)).to.equal(null)
    expect(submissionGate({ submissions: 5, evaluations: 0 }, on, startMs - day).allowed).to.equal(
      true
    )
  })

  it('does not backdate: work from before go-live is not counted', () => {
    // 23 submissions before go-live, one after.
    const submittedAt = [...Array(23).fill(startMs - day), startMs + day]
    expect(countSince(submittedAt, startMs)).to.equal(1)
    // None since go-live: the next one is free.
    expect(countSince(Array(23).fill(startMs - day), startMs)).to.equal(0)
    expect(submissionGate({ submissions: 0, evaluations: 0 }, on, live).allowed).to.equal(true)
  })

  it('asks for ten evaluations before a second submission', () => {
    expect(submissionGate({ submissions: 1, evaluations: 4 }, on, live)).to.deep.equal({
      allowed: false,
      required: 10,
      remaining: 6,
    })
    expect(submissionGate({ submissions: 1, evaluations: 10 }, on, live).allowed).to.equal(true)
  })

  it('asks for ten more with each further submission', () => {
    expect(submissionGate({ submissions: 3, evaluations: 25 }, on, live)).to.deep.equal({
      allowed: false,
      required: 30,
      remaining: 5,
    })
  })

  it('never locks the form on counts that have not loaded', () => {
    expect(submissionGate({ submissions: null, evaluations: 0 }, on, live).allowed).to.equal(true)
    expect(submissionGate({ submissions: 2, evaluations: null }, on, live).allowed).to.equal(true)
  })
})
