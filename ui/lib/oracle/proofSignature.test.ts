import { expect } from 'chai'
import { Wallet, utils } from 'ethers'
import { signProofAsAuthorized, type ProofSigner, type TypedProof } from './proofSignature'

const PROOF: TypedProof = {
  domain: {
    name: 'MoonDAO XP Oracle',
    version: '1.0.0',
    chainId: 42161,
    verifyingContract: '0x' + '1'.repeat(40),
  },
  types: {
    Proof: [
      { name: 'user', type: 'address' },
      { name: 'xpAmount', type: 'uint256' },
    ],
  },
  value: { user: '0x' + '2'.repeat(40), xpAmount: '5' },
}

const hsm = new Wallet('0x' + '01'.repeat(32))
const backup = new Wallet('0x' + '02'.repeat(32))

const signerFor = (wallet: Wallet, signWith: Wallet = wallet): ProofSigner => ({
  address: wallet.address as `0x${string}`,
  sign: async ({ domain, types, value }) =>
    (await signWith._signTypedData(domain, types, value)) as `0x${string}`,
})

const broken = (wallet: Wallet): ProofSigner => ({
  ...signerFor(wallet),
  sign: async () => {
    throw new Error('KMS is down')
  },
})

const signedBy = (signature: string) =>
  utils.verifyTypedData(PROOF.domain, PROOF.types, PROOF.value, signature)

describe('XP proof signing', () => {
  const { error } = console
  before(() => (console.error = () => {}))
  after(() => (console.error = error))

  const sign = (
    signers: { primary: ProofSigner; fallback?: () => ProofSigner },
    authorized: Wallet[]
  ) =>
    signProofAsAuthorized({
      ...signers,
      proof: PROOF,
      assertAuthorized: async (address) => {
        if (!authorized.some((wallet) => wallet.address === address)) {
          throw new Error(`not authorized: ${address}`)
        }
      },
    })

  const failure = async (attempt: Promise<unknown>) => {
    try {
      await attempt
    } catch (err: any) {
      return err.message as string
    }
    throw new Error('expected signing to fail')
  }

  it('signs with the primary key and leaves the fallback alone', async () => {
    let fallbackUsed = false
    const signature = await sign(
      {
        primary: signerFor(hsm),
        fallback: () => ((fallbackUsed = true), signerFor(backup)),
      },
      [hsm, backup]
    )
    expect(signedBy(signature)).to.equal(hsm.address)
    expect(fallbackUsed).to.equal(false)
  })

  it('refuses a primary key the oracle does not list, without trying the fallback', async () => {
    const message = await failure(
      sign({ primary: signerFor(hsm), fallback: () => signerFor(backup) }, [backup])
    )
    expect(message).to.equal(`not authorized: ${hsm.address}`)
  })

  it('uses the fallback key when the primary cannot sign', async () => {
    const signature = await sign(
      { primary: broken(hsm), fallback: () => signerFor(backup) },
      [hsm, backup]
    )
    expect(signedBy(signature)).to.equal(backup.address)
  })

  it('refuses a fallback key the oracle does not list', async () => {
    const message = await failure(
      sign({ primary: broken(hsm), fallback: () => signerFor(backup) }, [hsm])
    )
    expect(message).to.equal(`not authorized: ${backup.address}`)
  })

  it('refuses a signature made by a different key than the signer claims', async () => {
    const message = await failure(sign({ primary: signerFor(hsm, backup) }, [hsm, backup]))
    expect(message).to.equal(`Proof was signed by ${backup.address}, expected ${hsm.address}`)
  })
})
