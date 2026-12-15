import {
  clearPrizeFundingReturn,
  hasPrizeFundingReturn,
  isPrizeFundingReturn,
  parseOnrampReturn,
} from '@/lib/deprize/onrampReturn'
import { findCreatorMissionId } from '@/lib/mission/findCreatorMissionId'
import {
  mergeOnrampReloadUrl,
  onrampResumePath,
  sanitizeDefaultOnrampReturn,
} from '@/lib/onramp/onrampReturn'

describe('prize funding mission lookup', () => {
  it('preserves prize funding params when mock or headless Coinbase checkout reloads locally', () => {
    const redirect =
      'https://moondao.com/deprize/arb/0?fundProject=87&onrampSuccess=true#deprize-prize-pool'
    expect(mergeOnrampReloadUrl('http://localhost:3000/deprize/arb/0', redirect)).to.equal(
      'http://localhost:3000/deprize/arb/0?fundProject=87&onrampSuccess=true#deprize-prize-pool'
    )
    expect(
      mergeOnrampReloadUrl('http://localhost:3000/deprize/arb/0?outcome=1&amount=0.5', redirect)
    ).to.equal(
      'http://localhost:3000/deprize/arb/0?fundProject=87&onrampSuccess=true#deprize-prize-pool'
    )
    expect(
      mergeOnrampReloadUrl(
        'http://localhost:3000/deprize/arb/0?amount=0.5',
        'https://moondao.com/deprize/arb/0?outcome=2&onrampSuccess=true'
      )
    ).to.equal('http://localhost:3000/deprize/arb/0?outcome=2&onrampSuccess=true')
    expect(
      mergeOnrampReloadUrl(
        'http://localhost:3000/deprize/arb/0?fundProject=87&amount=0.5',
        'https://moondao.com/deprize/arb/0?outcome=2&amount=0.25&onrampSuccess=true'
      )
    ).to.equal('http://localhost:3000/deprize/arb/0?outcome=2&amount=0.25&onrampSuccess=true')
    expect(
      mergeOnrampReloadUrl(
        'http://localhost:3000/mission/1?stage=1',
        'https://moondao.com/mission/1?onrampSuccess=true'
      )
    ).to.equal('http://localhost:3000/mission/1?stage=1&onrampSuccess=true')
  })

  it('resumes a MoonPay contribution at the root or on the same race without replacing a bet', () => {
    const path = '/deprize/arb/0?fundProject=87'
    for (const current of ['/', '/deprize/arb/0', '/deprize/arb/0#deprize-prize-pool']) {
      expect(onrampResumePath(path, current)).to.equal(`${path}&onrampSuccess=true`)
    }
    expect(onrampResumePath(path, '/deprize/arb/0?outcome=1&onrampSuccess=true')).to.equal(null)
    expect(onrampResumePath('/deprize/arb/0?fundProject=87&outcome=1', '/deprize/arb/0')).to.equal(
      null
    )
    expect(onrampResumePath('/join', '/join')).to.equal(null)
  })

  it('strips leftover funding return markers from default MoonPay return paths', () => {
    expect(sanitizeDefaultOnrampReturn('/deprize/arb/0', '?fundProject=87')).to.equal(
      '/deprize/arb/0'
    )
    expect(
      sanitizeDefaultOnrampReturn('/deprize/arb/0', '?fundProject=87&ref=test&onrampSuccess=true')
    ).to.equal('/deprize/arb/0?ref=test')
    expect(sanitizeDefaultOnrampReturn('/deprize/arb/0', '')).to.equal('/deprize/arb/0')
  })

  it('drops only the funding return flags when the contribution is dismissed', () => {
    const path = '/deprize/arb/0?fundProject=87&ref=test&onrampSuccess=true#deprize-prize-pool'
    expect(clearPrizeFundingReturn(path)).to.equal('/deprize/arb/0?ref=test#deprize-prize-pool')
  })

  it('resumes only the matching contribution form, never an outcome ticket', () => {
    const query = { onrampSuccess: 'true', fundProject: '87' }
    expect(isPrizeFundingReturn(query, 87)).to.equal(true)
    expect(parseOnrampReturn(query).active).to.equal(false)
    expect(isPrizeFundingReturn(query, 88)).to.equal(false)
    expect(isPrizeFundingReturn(query, undefined)).to.equal(false)
    expect(isPrizeFundingReturn({ ...query, outcome: '0' }, 87)).to.equal(false)
    expect(isPrizeFundingReturn({ onrampSuccess: 'true' }, 87)).to.equal(false)
    expect(isPrizeFundingReturn({ fundProject: '87' }, 87)).to.equal(false)
    expect(hasPrizeFundingReturn({ fundProject: '87' }, 87)).to.equal(true)
    expect(hasPrizeFundingReturn({ fundProject: '87', outcome: '0' }, 87)).to.equal(false)
  })

  it('finds the first mission when it is the only one and never reads currId', async () => {
    const reads: number[] = []
    const id = await findCreatorMissionId(1, 87, async (missionId) => {
      reads.push(missionId)
      return 87
    })
    expect(id).to.equal(0)
    expect(reads).to.deep.equal([0])
  })

  it('distinguishes Touchdown from an unknown project and other creator-local IDs', async () => {
    const current = [87, 88, 89]
    const lookup = (project: number) =>
      findCreatorMissionId(current.length, project, async (id) => current[id])
    expect(await lookup(87)).to.equal(0)
    expect(await lookup(88)).to.equal(1)
    expect(await lookup(89)).to.equal(2)
    expect(await lookup(83)).to.equal(null)
  })

  it('does not treat an empty table or an unset project mapping as a match', async () => {
    expect(await findCreatorMissionId(0, 87, async () => 87)).to.equal(null)
    expect(await findCreatorMissionId(1, 0, async () => 0)).to.equal(null)
  })

  it('keeps the existing upper bound inclusive', async () => {
    const read = async (id: number) => id + 1
    expect(await findCreatorMissionId(500, 201, read)).to.equal(200)
    expect(await findCreatorMissionId(500, 202, read)).to.equal(null)
  })
})
