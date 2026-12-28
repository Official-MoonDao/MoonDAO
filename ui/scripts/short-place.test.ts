import { expect } from 'chai'
import { shortPlace } from '../lib/network/shortPlace'

describe('shortPlace', () => {
  const cases: [string, string][] = [
    ['Ocala, FL, USA', 'Ocala, FL'],
    ['California, USA', 'California, USA'],
    ['Slovenia', 'Slovenia'],
    ['Florianópolis, Santa Catarina, Brazil', 'Florianópolis, Brazil'],
    ['87010 Terranova da Sibari, Province of Cosenza, Italy', 'Terranova da Sibari, Italy'],
    ['12 Main St, Boston, MA 02110, USA', 'Boston, MA'],
    ['Washington, D.C., USA', 'Washington, D.C.'],
    ['', ''],
  ]
  for (const [full, short] of cases) {
    it(`shortens "${full}"`, () => expect(shortPlace(full)).to.equal(short))
  }
})
