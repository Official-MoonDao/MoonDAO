import {
  XP_ORACLE_NAME,
  XP_ORACLE_VERSION,
  XP_ORACLE_CHAIN_ID,
  XP_ORACLE_CHAIN,
  XP_ORACLE_ADDRESSES,
  GCP_HSM_SIGNER_ADDRESS,
} from 'const/config'
import { Wallet, utils as ethersUtils, providers } from 'ethers'
import { getContract, readContract } from 'thirdweb'
import { getHSMSigner, isHSMAvailable } from '@/lib/google/hsm-signer'
import { arbitrum, sepolia } from '@/lib/rpc/chains'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { signProofAsAuthorized, type ProofSigner } from './proofSignature'

type Address = `0x${string}`
type Hex = `0x${string}`

function normalizePk(pk?: string): `0x${string}` {
  if (!pk) throw new Error('ORACLE_SIGNER_PK missing')
  return (pk.startsWith('0x') ? pk : `0x${pk}`) as `0x${string}`
}

export type SignedProofResult = {
  validAfter: bigint
  validBefore: bigint
  signature: Hex
  context: Hex
}

// Minimal ABI for XPOracle
const XP_ORACLE_ABI = [
  {
    type: 'function',
    name: 'isSigner',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'domainSeparator',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'bytes32' }],
  },
  {
    type: 'function',
    name: 'verifyProof',
    stateMutability: 'view',
    inputs: [
      {
        name: 'proof',
        type: 'tuple',
        components: [
          { name: 'user', type: 'address' },
          { name: 'verifier', type: 'address' },
          { name: 'contextHash', type: 'bytes32' },
          { name: 'xpAmount', type: 'uint256' },
          { name: 'validAfter', type: 'uint256' },
          { name: 'validBefore', type: 'uint256' },
        ],
      },
      { name: 'signature', type: 'bytes' },
    ],
    outputs: [{ type: 'bool' }],
  },
]

function privateKeySigner(): ProofSigner {
  const wallet = new Wallet(normalizePk(process.env.XP_ORACLE_SIGNER_PK))
  return {
    address: wallet.address as Address,
    sign: async ({ domain, types, value }) =>
      (await wallet._signTypedData(domain, types, value)) as Hex,
  }
}

/** The HSM key with the private key behind it, or the private key alone without an HSM. */
async function selectSigners(): Promise<{ primary: ProofSigner; fallback?: () => ProofSigner }> {
  if (isHSMAvailable()) {
    try {
      const hsm = getHSMSigner()
      return {
        primary: {
          address: await hsm.getAddress(),
          sign: async ({ domain, types, value }) =>
            (await hsm.signTypedData(domain, types, value)).signature,
        },
        fallback: privateKeySigner,
      }
    } catch (error) {
      console.warn('HSM signer failed, falling back to private key:', error)
      return { primary: privateKeySigner() }
    }
  }

  const primary = privateKeySigner()
  if (
    GCP_HSM_SIGNER_ADDRESS &&
    primary.address.toLowerCase() !== GCP_HSM_SIGNER_ADDRESS.toLowerCase()
  ) {
    console.warn(
      `Address mismatch: private key address ${primary.address} does not match expected HSM address ${GCP_HSM_SIGNER_ADDRESS}`
    )
  }
  return { primary }
}

export async function signOracleProof(params: {
  user: Address
  verifier: Address
  contextHash: Hex
  xpAmount: bigint // still required by oracle proof
  validitySeconds?: number
  // Remove authToken requirement
}): Promise<{ validAfter: bigint; validBefore: bigint; signature: Hex }> {
  if (!XP_ORACLE_NAME || !XP_ORACLE_VERSION) {
    throw new Error('Oracle env not configured')
  }

  const { primary, fallback } = await selectSigners()

  // Pre-flight: check if signer has enough funds to complete transactions
  const twChain =
    process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? arbitrum : sepolia

  // Check wallet balance using existing Infura chain configurations
  const provider = new providers.JsonRpcProvider(twChain.rpc)
  const balance = await provider.getBalance(primary.address)

  // Ensure minimum balance for gas fees (0.01 ETH equivalent)
  const minBalance = BigInt(10_000_000_000_000_000) // 0.01 ETH in wei

  if (balance.lt(minBalance)) {
    throw new Error(
      `Oracle signer has insufficient funds: ${ethersUtils.formatEther(
        balance
      )} ETH. Please contact support.`
    )
  }

  const oracleAddress = XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN] as Address
  const oracleContract = getContract({
    client: serverClient,
    chain: twChain,
    address: oracleAddress,
    abi: XP_ORACLE_ABI as any,
  })
  const onChainDomainSeparator = (await readContract({
    contract: oracleContract,
    method: 'domainSeparator',
    params: [],
  })) as Hex
  const assertAuthorized = async (address: Address) => {
    const authorized = (await readContract({
      contract: oracleContract,
      method: 'isSigner',
      params: [address],
    })) as boolean
    if (!authorized) {
      throw new Error(
        `Oracle signer not authorized: ${address}\noracle: ${oracleAddress}\nchainId: ${Number(
          XP_ORACLE_CHAIN_ID
        )}`
      )
    }
  }

  const now = Math.floor(Date.now() / 1000)
  // Avoid lower-bound time failures due to chain clock skew
  const validAfter = BigInt(0)
  const validBefore = BigInt(now + (params.validitySeconds ?? 60 * 60))

  const proof = {
    user: params.user,
    verifier: params.verifier,
    contextHash: params.contextHash,
    xpAmount: params.xpAmount.toString(),
    validAfter: validAfter.toString(),
    validBefore: validBefore.toString(),
  }

  const domain = {
    name: XP_ORACLE_NAME,
    version: XP_ORACLE_VERSION,
    chainId: Number(XP_ORACLE_CHAIN_ID),
    verifyingContract: XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN] as Address,
  } as const

  const localDomainSeparator = ethersUtils._TypedDataEncoder.hashDomain(
    domain as any
  ) as Hex
  if (
    onChainDomainSeparator.toLowerCase() !== localDomainSeparator.toLowerCase()
  ) {
    throw new Error(
      `Oracle EIP712 domain mismatch.\n` +
        `onChainDomainSeparator: ${onChainDomainSeparator}\n` +
        `localDomainSeparator:   ${localDomainSeparator}\n` +
        `name: ${domain.name}, version: ${domain.version}, chainId: ${domain.chainId}, verifyingContract: ${domain.verifyingContract}`
    )
  }

  const types = {
    Proof: [
      { name: 'user', type: 'address' },
      { name: 'verifier', type: 'address' },
      { name: 'contextHash', type: 'bytes32' },
      { name: 'xpAmount', type: 'uint256' },
      { name: 'validAfter', type: 'uint256' },
      { name: 'validBefore', type: 'uint256' },
    ],
  }

  const signature = await signProofAsAuthorized({
    primary,
    fallback,
    assertAuthorized,
    proof: { domain, types, value: proof },
  })

  return { validAfter, validBefore, signature }
}
