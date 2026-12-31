/**
 * Builds the Safe transaction that moves DePrize bet permits to a new signing key.
 * It signs and sends nothing. It only needs the new key's ADDRESS: never give it
 * the private key.
 *
 *   yarn deprize:signer-tx 0x<new signer address> [out.json]
 *
 * Load the file in the Safe Transaction Builder of the mint's owner. See "Permit
 * signing key" in docs/DEPRIZE_JURISDICTIONAL_CONTROLS.md for the order of steps.
 */
import { DEPRIZE_MINT_ADDRESSES } from 'const/config'
import { ethers } from 'ethers'
import { writeFileSync } from 'fs'

const RPC = process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc'
const MINT_ABI = [
  'function owner() view returns (address)',
  'function complianceSigner() view returns (address)',
  'function setComplianceSigner(address)',
]

async function main() {
  const [input, out = 'deprize-signer-safe-tx.json'] = process.argv.slice(2)
  if (!input || !ethers.utils.isAddress(input)) {
    throw new Error('Pass the address of the new signing key (0x plus 40 hex characters).')
  }
  const next = ethers.utils.getAddress(input)
  if (next === ethers.constants.AddressZero) {
    throw new Error('The zero address turns betting off. This script only changes the key.')
  }

  const provider = new ethers.providers.StaticJsonRpcProvider(RPC, 42161)
  const chainId = Number(await provider.send('eth_chainId', []))
  if (chainId !== 42161) throw new Error(`Expected Arbitrum One, but the RPC is chain ${chainId}`)
  const mint = new ethers.Contract(DEPRIZE_MINT_ADDRESSES.arbitrum, MINT_ABI, provider)
  const [owner, current, code, nonce, balance] = await Promise.all([
    mint.owner(),
    mint.complianceSigner(),
    provider.getCode(next),
    provider.getTransactionCount(next),
    provider.getBalance(next),
  ])

  if (next === current) throw new Error('That address is already the signer.')
  if (next === owner) throw new Error('The signer must not be the address that owns the mint.')
  if (code !== '0x') throw new Error('The signer must be a plain key, not a contract.')
  if (nonce > 0 || !balance.isZero()) {
    throw new Error(
      'That address has been used on Arbitrum. Make a new key that does nothing except sign permits.'
    )
  }

  const tx = {
    version: '1.0',
    chainId: '42161',
    createdAt: 0,
    meta: {
      name: 'DePrize: change the permit signer',
      description: `setComplianceSigner(${next}). Replaces ${current}.`,
      txBuilderVersion: '1.16.5',
      createdFromSafeAddress: owner,
    },
    transactions: [
      {
        to: mint.address,
        value: '0',
        data: mint.interface.encodeFunctionData('setComplianceSigner', [next]),
        contractMethod: null,
        contractInputsValues: null,
      },
    ],
  }
  writeFileSync(out, JSON.stringify(tx, null, 2) + '\n')
  console.log('mint          ', mint.address)
  console.log('sent by (Safe)', owner)
  console.log('signer now    ', current)
  console.log('signer next   ', next)
  console.log('wrote         ', out)
}

main().catch((err) => {
  console.error(err.message || err)
  process.exit(1)
})
