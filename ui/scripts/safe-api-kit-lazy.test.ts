import SafeApiKit from '@safe-global/api-kit'
import { expect } from 'chai'
import { createLazySafeApiKit } from '@/lib/safe/useSafeApiKit'

describe('createLazySafeApiKit', () => {
  it('calls SafeApiKit methods on the instance so private fields stay readable', async () => {
    const kit = new SafeApiKit({
      chainId: 42161n,
      txServiceUrl: 'https://example.com/api/safe/42161',
    })
    const lazy = createLazySafeApiKit(async () => kit)

    try {
      await lazy.getTransaction('0xabc')
      throw new Error('expected the transaction service request to fail')
    } catch (err: any) {
      expect(String(err?.message || err)).to.not.match(/Cannot read properties of undefined/)
      expect(String(err?.message || err)).to.not.match(/txServiceBaseUrl/)
    }
  })

  it('keeps a class method bound when the loader resolves', async () => {
    class Kit {
      #label = 'bound'
      async getTransaction(hash: string) {
        return `${this.#label}:${hash}`
      }
      async getPendingTransactions() {
        return { results: [this.#label] }
      }
      async proposeTransaction() {
        return this.#label
      }
      async confirmTransaction() {
        return this.#label
      }
    }

    const kit = new Kit()
    const lazy = createLazySafeApiKit(async () => kit as unknown as SafeApiKit)

    expect(await lazy.getTransaction('0xabc')).to.equal('bound:0xabc')
    expect(await lazy.getPendingTransactions('0xsafe')).to.deep.equal({ results: ['bound'] })
    expect(await lazy.proposeTransaction({} as any)).to.equal('bound')
    expect(await lazy.confirmTransaction('0xabc', '0x')).to.equal('bound')
  })
})
