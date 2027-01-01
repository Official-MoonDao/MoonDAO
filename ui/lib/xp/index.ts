import {
  XP_ORACLE_NAME,
  XP_ORACLE_VERSION,
  XP_ORACLE_CHAIN_ID,
  XP_ORACLE_CHAIN,
  XP_ORACLE_ADDRESSES,
  XP_MANAGER_ADDRESSES,
  HAS_VOTING_POWER_VERIFIER_ADDRESSES,
  HAS_VOTED_VERIFIER_ADDRESSES,
  HAS_COMPLETED_CITIZEN_PROFILE_VERIFIER_ADDRESSES,
  HAS_JOINED_A_TEAM_VERIFIER_ADDRESSES,
  HAS_CONTRIBUTED_VERIFIER_ADDRESSES,
  HAS_SUBMITTED_PR_VERIFIER_ADDRESSES,
  HAS_SUBMITTED_ISSUE_VERIFIER_ADDRESSES,
} from 'const/config'
import { utils as ethersUtils } from 'ethers'
import { NextApiRequest } from 'next'
import {
  getContract,
  prepareContractCall,
  sendTransaction,
  readContract,
} from 'thirdweb'
import { Address, Hex } from 'thirdweb'
import { privateKeyToAccount as twPrivateKeyToAccount } from 'thirdweb/wallets'
import { isHSMAvailable, createHSMWallet } from '@/lib/google/hsm-signer'
import { arbitrum, sepolia } from '@/lib/rpc/chains'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { XP_VERIFIERS } from '@/lib/xp/config'
import { signOracleProof } from '../oracle'

function normalizePk(pk?: string): `0x${string}` {
  if (!pk) throw new Error('ORACLE_SIGNER_PK missing')
  return (pk.startsWith('0x') ? pk : `0x${pk}`) as `0x${string}`
}

/**
 * Create an account for signing transactions, using HSM if available
 */
async function createSignerAccount(): Promise<any> {
  if (isHSMAvailable()) {
    // Use HSM wallet for both oracle signing and transaction sending
    return await createHSMWallet()
  } else {
    // Fall back to private key account
    const relayerPk = normalizePk(process.env.XP_ORACLE_SIGNER_PK)
    return twPrivateKeyToAccount({
      client: serverClient,
      privateKey: relayerPk,
    })
  }
}

function getVerifierId(verifierAddress: Address): bigint {
  const verifier = XP_VERIFIERS.find(
    (verifier: any) =>
      verifier.verifierAddress.toLowerCase() === verifierAddress.toLowerCase()
  )
  if (verifier?.verifierId === undefined) {
    throw new Error(`Verifier not found for address: ${verifierAddress}`)
  }
  return BigInt(verifier.verifierId)
}

export function getUserAndAccessToken(req: NextApiRequest) {
  if (req.method === 'GET') {
    const { user, accessToken } = req.query as {
      user?: string
      accessToken?: string
    }
    return { user, accessToken }
  } else {
    const { user, accessToken } = JSON.parse(req.body) as {
      user?: string
      accessToken?: string
    }
    return { user, accessToken }
  }
}

const { keccak256, defaultAbiCoder } = ethersUtils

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

// Minimal ABIs for read helpers
const XP_MANAGER_READ_ABI = [
  {
    type: 'function',
    name: 'usedProofs',
    stateMutability: 'view',
    inputs: [{ name: 'claimId', type: 'bytes32' }],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'verifiers',
    stateMutability: 'view',
    inputs: [{ name: 'id', type: 'uint256' }],
    outputs: [{ type: 'address' }],
  },
] as const

const VERIFIER_READ_ABI = [
  {
    type: 'function',
    name: 'claimId',
    stateMutability: 'view',
    inputs: [
      { name: 'user', type: 'address' },
      { name: 'context', type: 'bytes' },
    ],
    outputs: [{ type: 'bytes32' }],
  },
] as const

const VERIFIER_ABI = [
  {
    type: 'function',
    name: 'xpPerClaim',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ type: 'uint256' }],
  },
]

/**
 * Check whether a user has already claimed XP from a given verifier/context.
 * Works with any IXPVerifier implementation as long as you supply the exact context
 * that the verifier expects for its claimId derivation.
 */
export async function hasClaimedFromVerifier(params: {
  user: Address
  context: Hex
  verifierAddress?: Address
  verifierId?: bigint
  xpManager?: Address
}): Promise<boolean> {
  const twChain =
    process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? arbitrum : sepolia

  const xpManagerAddress =
    params.xpManager || (XP_MANAGER_ADDRESSES[XP_ORACLE_CHAIN] as Address)
  if (!xpManagerAddress) throw new Error('XP Manager address not configured')

  // Resolve verifier address if only an id is provided
  let verifierAddress = params.verifierAddress
  if (!verifierAddress) {
    if (params.verifierId === undefined)
      throw new Error('Provide verifierAddress or verifierId')

    const xpManagerContract = getContract({
      client: serverClient,
      chain: twChain,
      address: xpManagerAddress,
      abi: XP_MANAGER_READ_ABI as any,
    })
    verifierAddress = (await readContract({
      contract: xpManagerContract,
      method: 'verifiers',
      params: [params.verifierId],
    })) as Address

    if (
      !verifierAddress ||
      verifierAddress === '0x0000000000000000000000000000000000000000'
    )
      throw new Error('Verifier not found for provided id')
  }

  // Compute claimId via the verifier
  const verifierContract = getContract({
    client: serverClient,
    chain: twChain,
    address: verifierAddress as Address,
    abi: VERIFIER_READ_ABI as any,
  })

  const claimId = (await readContract({
    contract: verifierContract,
    method: 'claimId',
    params: [params.user, params.context],
  })) as Hex

  // Check XPManager.usedProofs(claimId)
  const xpManagerRead = getContract({
    client: serverClient,
    chain: twChain,
    address: xpManagerAddress,
    abi: XP_MANAGER_READ_ABI as any,
  })

  const alreadyClaimed = (await readContract({
    contract: xpManagerRead,
    method: 'usedProofs',
    params: [claimId],
  })) as boolean

  return alreadyClaimed
}

async function fetchVerifierXp(verifierAddress: Address): Promise<bigint> {
  const twChain =
    process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? arbitrum : sepolia
  const contract = getContract({
    client: serverClient,
    chain: twChain,
    address: verifierAddress,
    abi: VERIFIER_ABI as any,
  })
  const value = (await readContract({
    contract,
    method: 'xpPerClaim',
    params: [],
  })) as string | bigint
  return BigInt(value as any)
}

export async function signHasVotingPowerProof(params: {
  user: Address
  votingPower: bigint // Changed from minVotingPower to votingPower for clarity
  validitySeconds?: number
}): Promise<SignedProofResult> {
  if (
    !XP_ORACLE_NAME ||
    !XP_ORACLE_VERSION ||
    !XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN]
  ) {
    throw new Error('Oracle env not configured')
  }

  // For bulk claims, the context hash is based on the user's voting power
  const contextHash = keccak256(
    defaultAbiCoder.encode(['uint256'], [params.votingPower.toString()])
  ) as Hex

  const verifierAddress = HAS_VOTING_POWER_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address

  // For staged verifiers, we use 0 as xpAmount since it will be calculated by the contract
  const { validAfter, validBefore, signature } = await signOracleProof({
    user: params.user,
    verifier: verifierAddress,
    contextHash,
    xpAmount: BigInt(0), // XP amount not used in verification for staged verifiers
    validitySeconds: params.validitySeconds,
  })

  // Context format for staged verifiers: (votingPower, xpAmount, validAfter, validBefore, signature)
  // The xpAmount is set to 0 since the staged verifier will calculate it
  const context = defaultAbiCoder.encode(
    ['uint256', 'uint256', 'uint256', 'uint256', 'bytes'],
    [
      params.votingPower.toString(), // User's voting power
      '0', // XP amount not used for staged verifiers
      validAfter.toString(),
      validBefore.toString(),
      signature,
    ]
  ) as Hex

  return {
    validAfter,
    validBefore,
    signature,
    context,
  }
}

export async function signHasVotedProof(params: {
  user: Address
  votes: bigint // Changed from minVotes to votes for clarity
  validitySeconds?: number
  authToken?: string // Required for HSM operations
}): Promise<SignedProofResult> {
  if (
    !XP_ORACLE_NAME ||
    !XP_ORACLE_VERSION ||
    !XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN]
  ) {
    throw new Error('Oracle env not configured')
  }

  // For bulk claims, the context hash is based on the user's vote count
  const contextHash = keccak256(
    defaultAbiCoder.encode(['uint256'], [params.votes.toString()])
  ) as Hex

  const verifierAddress = HAS_VOTED_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address

  // For staged verifiers, we use 0 as xpAmount since it will be calculated by the contract
  const { validAfter, validBefore, signature } = await signOracleProof({
    user: params.user,
    verifier: verifierAddress,
    contextHash,
    xpAmount: BigInt(0), // XP amount not used in verification for staged verifiers
    validitySeconds: params.validitySeconds,
  })

  // Context format for staged verifiers: (votes, xpAmount, validAfter, validBefore, signature)
  // The xpAmount is set to 0 since the staged verifier will calculate it
  const context = defaultAbiCoder.encode(
    ['uint256', 'uint256', 'uint256', 'uint256', 'bytes'],
    [
      params.votes.toString(), // User's vote count
      '0', // XP amount not used for staged verifiers
      validAfter.toString(),
      validBefore.toString(),
      signature,
    ]
  ) as Hex

  return {
    validAfter,
    validBefore,
    signature,
    context,
  }
}

export async function signOwnsCitizenProof(params: {
  user: Address
  // xpAmount removed from caller API; fetched from chain per verifier
  validitySeconds?: number
}): Promise<SignedProofResult> {
  if (
    !XP_ORACLE_NAME ||
    !XP_ORACLE_VERSION ||
    !XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN]
  ) {
    throw new Error('Oracle env not configured')
  }

  // For OwnsCitizenNFT, the context only contains the xpAmount (which is ignored by the verifier)
  // We still need to encode it for the contextHash calculation
  const verifierAddress = HAS_COMPLETED_CITIZEN_PROFILE_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address
  const xpAmount = await fetchVerifierXp(verifierAddress)

  const contextHash = keccak256(
    defaultAbiCoder.encode(['uint256'], [xpAmount.toString()])
  ) as Hex

  const { validAfter, validBefore, signature } = await signOracleProof({
    user: params.user,
    verifier: verifierAddress,
    contextHash,
    xpAmount,
    validitySeconds: params.validitySeconds,
  })

  const context = defaultAbiCoder.encode(
    ['uint256', 'uint256', 'uint256', 'bytes'],
    [
      xpAmount.toString(), // OwnsCitizenNFT expects just xpAmount in context
      validAfter.toString(),
      validBefore.toString(),
      signature,
    ]
  ) as Hex

  return {
    validAfter,
    validBefore,
    signature,
    context,
  }
}

// Minimal ABI for XPManager.claimXPFor(address,uint256,bytes) and claimBulkXPFor
const XP_MANAGER_ABI = [
  {
    type: 'function',
    name: 'claimXPFor',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'user', type: 'address' },
      { name: 'conditionId', type: 'uint256' },
      { name: 'context', type: 'bytes' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'claimBulkXPFor',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'user', type: 'address' },
      { name: 'conditionId', type: 'uint256' },
      { name: 'context', type: 'bytes' },
    ],
    outputs: [],
  },
] as const

/**
 * Generic bulk claim function that can be used for any staged verifier
 */
export async function submitBulkClaimFor(params: {
  user: Address
  context: Hex
  verifierId: bigint
  verifierAddress: Address
  xpManager?: Address
}): Promise<{ txHash: Hex }> {
  const twChain =
    process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? arbitrum : sepolia
  const account = await createSignerAccount()

  const contractAddress =
    params.xpManager || (XP_MANAGER_ADDRESSES[XP_ORACLE_CHAIN] as Address)
  if (!contractAddress) throw new Error('XP Manager address missing for chain')

  const contract = getContract({
    client: serverClient,
    chain: twChain,
    address: contractAddress,
    abi: XP_MANAGER_ABI as any,
  })

  // Pre-validate the oracle proof to avoid on-chain revert
  try {
    const [metricValue, , validAfter, validBefore, signature] =
      defaultAbiCoder.decode(
        ['uint256', 'uint256', 'uint256', 'uint256', 'bytes'],
        params.context
      ) as any

    const oracleAddress = XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN] as Address
    const contextHash = keccak256(
      defaultAbiCoder.encode(['uint256'], [metricValue])
    ) as Hex

    const oracleContract = getContract({
      client: serverClient,
      chain: twChain,
      address: oracleAddress,
      abi: XP_ORACLE_ABI as any,
    })

    const ok = (await readContract({
      contract: oracleContract,
      method: 'verifyProof',
      params: [
        {
          user: params.user,
          verifier: params.verifierAddress,
          contextHash,
          xpAmount: '0', // XP amount is 0 for staged verifiers
          validAfter: validAfter.toString(),
          validBefore: validBefore.toString(),
        },
        signature,
      ],
    })) as boolean

    if (!ok) {
      // Try to recover signer for additional context
      const proofForRecovery = {
        user: params.user,
        verifier: params.verifierAddress,
        contextHash,
        xpAmount: '0',
        validAfter: validAfter.toString(),
        validBefore: validBefore.toString(),
      }
      let recovered: string | undefined
      try {
        recovered = ethersUtils.verifyTypedData(
          {
            name: XP_ORACLE_NAME,
            version: XP_ORACLE_VERSION,
            chainId: Number(XP_ORACLE_CHAIN_ID),
            verifyingContract: oracleAddress,
          } as any,
          {
            Proof: [
              { name: 'user', type: 'address' },
              { name: 'verifier', type: 'address' },
              { name: 'contextHash', type: 'bytes32' },
              { name: 'xpAmount', type: 'uint256' },
              { name: 'validAfter', type: 'uint256' },
              { name: 'validBefore', type: 'uint256' },
            ],
          } as any,
          proofForRecovery as any,
          signature as Hex
        )
      } catch {}

      throw new Error(
        `Error - Invalid oracle proof\n\ncontract: ${contractAddress}\nchainId: ${twChain.id}` +
          (recovered ? `\nrecoveredSigner: ${recovered}` : '')
      )
    }
  } catch (e) {
    // Bubble up decode/verify errors to the API layer
    throw e as Error
  }

  const transaction = prepareContractCall({
    contract,
    method: 'claimBulkXPFor' as string,
    params: [params.user, params.verifierId, params.context],
  })

  const { transactionHash } = await sendTransaction({
    account,
    transaction,
  })

  return { txHash: transactionHash as Hex }
}

export async function submitHasVotingPowerBulkClaimFor(params: {
  user: Address
  context: Hex
}): Promise<{ txHash: Hex }> {
  const verifierAddress = HAS_VOTING_POWER_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address
  const verifierId = getVerifierId(verifierAddress)

  return submitBulkClaimFor({
    user: params.user,
    context: params.context,
    verifierId,
    verifierAddress,
  })
}

export async function submitHasVotedBulkClaimFor(params: {
  user: Address
  context: Hex
}): Promise<{ txHash: Hex }> {
  const verifierAddress = HAS_VOTED_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address
  const verifierId = getVerifierId(verifierAddress)

  return submitBulkClaimFor({
    user: params.user,
    context: params.context,
    verifierId,
    verifierAddress,
  })
}

export async function signHasContributedProof(params: {
  user: Address
  contributions: bigint
  validitySeconds?: number
}): Promise<SignedProofResult> {
  if (
    !XP_ORACLE_NAME ||
    !XP_ORACLE_VERSION ||
    !XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN]
  ) {
    throw new Error('Oracle env not configured')
  }

  // For bulk claims, the context hash is based on the user's contributions
  const contextHash = keccak256(
    defaultAbiCoder.encode(['uint256'], [params.contributions.toString()])
  ) as Hex

  const verifierAddress = HAS_CONTRIBUTED_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address
  const verifierId = getVerifierId(verifierAddress)

  // For staged verifiers, we use 0 as xpAmount since it will be calculated by the contract
  const { validAfter, validBefore, signature } = await signOracleProof({
    user: params.user,
    verifier: verifierAddress,
    contextHash,
    xpAmount: BigInt(0), // XP amount not used in verification for staged verifiers
    validitySeconds: params.validitySeconds,
  })

  // Context format for staged verifiers: (contributions, xpAmount, validAfter, validBefore, signature)
  // The xpAmount is set to 0 since the staged verifier will calculate it
  const context = defaultAbiCoder.encode(
    ['uint256', 'uint256', 'uint256', 'uint256', 'bytes'],
    [
      params.contributions.toString(), // User's contributions
      '0', // XP amount not used for staged verifiers
      validAfter.toString(),
      validBefore.toString(),
      signature,
    ]
  ) as Hex

  return {
    validAfter,
    validBefore,
    signature,
    context,
  }
}

export async function submitHasContributedBulkClaimFor(params: {
  user: Address
  context: Hex
}): Promise<{ txHash: Hex }> {
  const verifierAddress = HAS_CONTRIBUTED_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address
  const verifierId = getVerifierId(verifierAddress)

  return submitBulkClaimFor({
    user: params.user,
    context: params.context,
    verifierId,
    verifierAddress,
  })
}

/**
 * Submit a claim for citizen profile completion XP
 * @param params User address and context
 * @returns Transaction hash
 */
export async function submitHasCompletedCitizenProfileClaimFor(params: {
  user: Address
  context: Hex
}): Promise<{ txHash: Hex }> {
  const twChain =
    process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? arbitrum : sepolia
  const account = await createSignerAccount()

  const contractAddress = XP_MANAGER_ADDRESSES[XP_ORACLE_CHAIN] as Address
  const verifierAddress = HAS_COMPLETED_CITIZEN_PROFILE_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address
  const verifierId = getVerifierId(verifierAddress)
  if (!contractAddress) throw new Error('XP Manager address missing for chain')

  const contract = getContract({
    client: serverClient,
    chain: twChain,
    address: contractAddress,
    abi: XP_MANAGER_ABI as any,
  })

  // Pre-validate the oracle proof to avoid on-chain revert
  try {
    const [profileCompleted, xpAmount, validAfter, validBefore, signature] =
      defaultAbiCoder.decode(
        ['uint256', 'uint256', 'uint256', 'uint256', 'bytes'],
        params.context
      ) as any

    const oracleAddress = XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN] as Address
    const contextHash = keccak256(
      defaultAbiCoder.encode(['uint256'], [profileCompleted])
    ) as Hex

    const oracleContract = getContract({
      client: serverClient,
      chain: twChain,
      address: oracleAddress,
      abi: XP_ORACLE_ABI as any,
    })

    const ok = (await readContract({
      contract: oracleContract,
      method: 'verifyProof',
      params: [
        {
          user: params.user,
          verifier: verifierAddress,
          contextHash,
          xpAmount: xpAmount.toString(),
          validAfter: validAfter.toString(),
          validBefore: validBefore.toString(),
        },
        signature,
      ],
    })) as boolean

    if (!ok) {
      // Try to recover signer for additional context
      const proofForRecovery = {
        user: params.user,
        verifier: verifierAddress,
        contextHash,
        xpAmount: xpAmount.toString(),
        validAfter: validAfter.toString(),
        validBefore: validBefore.toString(),
      }
      let recovered: string | undefined
      try {
        recovered = ethersUtils.verifyTypedData(
          {
            name: XP_ORACLE_NAME,
            version: XP_ORACLE_VERSION,
            chainId: Number(XP_ORACLE_CHAIN_ID),
            verifyingContract: oracleAddress,
          } as any,
          {
            Proof: [
              { name: 'user', type: 'address' },
              { name: 'verifier', type: 'address' },
              { name: 'contextHash', type: 'bytes32' },
              { name: 'xpAmount', type: 'uint256' },
              { name: 'validAfter', type: 'uint256' },
              { name: 'validBefore', type: 'uint256' },
            ],
          } as any,
          proofForRecovery as any,
          signature as Hex
        )
      } catch {}

      throw new Error(
        `Error - Invalid oracle proof\n\ncontract: ${contractAddress}\nchainId: ${twChain.id}` +
          (recovered ? `\nrecoveredSigner: ${recovered}` : '')
      )
    }
  } catch (e) {
    // Bubble up decode/verify errors to the API layer
    throw e as Error
  }

  const transaction = prepareContractCall({
    contract,
    method: 'claimXPFor' as string,
    params: [params.user, verifierId, params.context],
  })

  const { transactionHash } = await sendTransaction({
    account,
    transaction,
  })

  return { txHash: transactionHash as Hex }
}

/**
 * Sign a proof that a user has completed their citizen profile
 * @param params User address and validity period
 * @returns Signed proof result with context
 */
export async function signHasCompletedCitizenProfileProof(params: {
  user: Address
  validitySeconds?: number
}): Promise<SignedProofResult> {
  if (
    !XP_ORACLE_NAME ||
    !XP_ORACLE_VERSION ||
    !XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN]
  ) {
    throw new Error('Oracle env not configured')
  }

  // For citizen profile completion, we use a simple boolean context (1 for completed)
  const profileCompleted = BigInt(1)
  const contextHash = keccak256(
    defaultAbiCoder.encode(['uint256'], [profileCompleted.toString()])
  ) as Hex

  const verifierAddress = HAS_COMPLETED_CITIZEN_PROFILE_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address

  // Fetch the actual XP amount from the verifier contract so the oracle proof
  // is always consistent with whatever xpPerClaim the contract was deployed with.
  const xpAmount = await fetchVerifierXp(verifierAddress)
  const { validAfter, validBefore, signature } = await signOracleProof({
    user: params.user,
    verifier: verifierAddress,
    contextHash,
    xpAmount,
    validitySeconds: params.validitySeconds,
  })

  // Context format: (profileCompleted, xpAmount, validAfter, validBefore, signature)
  const context = defaultAbiCoder.encode(
    ['uint256', 'uint256', 'uint256', 'uint256', 'bytes'],
    [
      profileCompleted.toString(), // 1 indicates profile is completed
      xpAmount.toString(),
      validAfter.toString(),
      validBefore.toString(),
      signature,
    ]
  ) as Hex

  return {
    validAfter,
    validBefore,
    signature,
    context,
  }
}

export async function signHasJoinedTeamProof(params: {
  user: Address
  validitySeconds?: number
}): Promise<SignedProofResult> {
  if (
    !XP_ORACLE_NAME ||
    !XP_ORACLE_VERSION ||
    !XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN]
  ) {
    throw new Error('Oracle env not configured')
  }

  // For team joining, we check if user has joined at least 1 team
  const teamsJoined = BigInt(1)
  const contextHash = keccak256(
    defaultAbiCoder.encode(['uint256'], [teamsJoined.toString()])
  ) as Hex

  const verifierAddress = HAS_JOINED_A_TEAM_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address

  // For single verifiers, we need to use the actual XP amount from the contract
  const xpAmount = await fetchVerifierXp(verifierAddress)

  const { validAfter, validBefore, signature } = await signOracleProof({
    user: params.user,
    verifier: verifierAddress,
    contextHash,
    xpAmount, // Use actual XP amount for single verifiers
    validitySeconds: params.validitySeconds,
  })

  // Context format for single verifiers: (teamsJoined, xpAmount, validAfter, validBefore, signature)
  const context = defaultAbiCoder.encode(
    ['uint256', 'uint256', 'uint256', 'uint256', 'bytes'],
    [
      teamsJoined.toString(), // User has joined at least 1 team
      xpAmount.toString(), // Use actual XP amount
      validAfter.toString(),
      validBefore.toString(),
      signature,
    ]
  ) as Hex

  return {
    validAfter,
    validBefore,
    signature,
    context,
  }
}

export async function submitHasJoinedTeamClaimFor(params: {
  user: Address
  context: Hex
}): Promise<{ txHash: Hex }> {
  const twChain =
    process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? arbitrum : sepolia
  const account = await createSignerAccount()

  const contractAddress = XP_MANAGER_ADDRESSES[XP_ORACLE_CHAIN] as Address

  const verifierAddress = HAS_JOINED_A_TEAM_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address
  const verifierId = getVerifierId(verifierAddress)
  if (!contractAddress) throw new Error('XP Manager address missing for chain')

  const contract = getContract({
    client: serverClient,
    chain: twChain,
    address: contractAddress,
    abi: XP_MANAGER_ABI as any,
  })

  // Pre-validate the oracle proof to surface signing errors before wasting gas
  try {
    const [teamsJoined, xpAmount, validAfter, validBefore, signature] =
      defaultAbiCoder.decode(
        ['uint256', 'uint256', 'uint256', 'uint256', 'bytes'],
        params.context
      ) as any

    const oracleAddress = XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN] as Address
    const contextHash = keccak256(
      defaultAbiCoder.encode(['uint256'], [teamsJoined])
    ) as Hex

    const oracleContract = getContract({
      client: serverClient,
      chain: twChain,
      address: oracleAddress,
      abi: XP_ORACLE_ABI as any,
    })

    const ok = (await readContract({
      contract: oracleContract,
      method: 'verifyProof',
      params: [
        {
          user: params.user,
          verifier: verifierAddress,
          contextHash,
          xpAmount: xpAmount.toString(),
          validAfter: validAfter.toString(),
          validBefore: validBefore.toString(),
        },
        signature,
      ],
    })) as boolean

    if (!ok) {
      let recovered: string | undefined
      try {
        recovered = ethersUtils.verifyTypedData(
          {
            name: XP_ORACLE_NAME,
            version: XP_ORACLE_VERSION,
            chainId: Number(XP_ORACLE_CHAIN_ID),
            verifyingContract: oracleAddress,
          } as any,
          {
            Proof: [
              { name: 'user', type: 'address' },
              { name: 'verifier', type: 'address' },
              { name: 'contextHash', type: 'bytes32' },
              { name: 'xpAmount', type: 'uint256' },
              { name: 'validAfter', type: 'uint256' },
              { name: 'validBefore', type: 'uint256' },
            ],
          } as any,
          {
            user: params.user,
            verifier: verifierAddress,
            contextHash,
            xpAmount: xpAmount.toString(),
            validAfter: validAfter.toString(),
            validBefore: validBefore.toString(),
          } as any,
          signature as Hex
        )
      } catch {}

      throw new Error(
        `Error - Invalid oracle proof\n\ncontract: ${contractAddress}\nchainId: ${twChain.id}` +
          (recovered ? `\nrecoveredSigner: ${recovered}` : '')
      )
    }
  } catch (e) {
    throw e as Error
  }

  const transaction = prepareContractCall({
    contract,
    method: 'claimXPFor' as string,
    params: [params.user, verifierId, params.context],
  })

  const { transactionHash } = await sendTransaction({
    account,
    transaction,
  })

  return { txHash: transactionHash as Hex }
}

export async function signHasSubmittedPRProof(params: {
  user: Address
  prCount: bigint
  validitySeconds?: number
}): Promise<SignedProofResult> {
  if (
    !XP_ORACLE_NAME ||
    !XP_ORACLE_VERSION ||
    !XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN]
  ) {
    throw new Error('Oracle env not configured')
  }

  // For bulk claims, the context hash is based on the user's PR count
  const contextHash = keccak256(
    defaultAbiCoder.encode(['uint256'], [params.prCount.toString()])
  ) as Hex

  const verifierAddress = HAS_SUBMITTED_PR_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address

  // For staged verifiers, we use 0 as xpAmount since it will be calculated by the contract
  const { validAfter, validBefore, signature } = await signOracleProof({
    user: params.user,
    verifier: verifierAddress,
    contextHash,
    xpAmount: BigInt(0), // XP amount not used in verification for staged verifiers
    validitySeconds: params.validitySeconds,
  })

  // Context format for staged verifiers: (prCount, xpAmount, validAfter, validBefore, signature)
  // The xpAmount is set to 0 since the staged verifier will calculate it
  const context = defaultAbiCoder.encode(
    ['uint256', 'uint256', 'uint256', 'uint256', 'bytes'],
    [
      params.prCount.toString(), // User's PR count
      '0', // XP amount not used for staged verifiers
      validAfter.toString(),
      validBefore.toString(),
      signature,
    ]
  ) as Hex

  return {
    validAfter,
    validBefore,
    signature,
    context,
  }
}

export async function submitHasSubmittedPRBulkClaimFor(params: {
  user: Address
  context: Hex
}): Promise<{ txHash: Hex }> {
  const verifierAddress = HAS_SUBMITTED_PR_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address
  const verifierId = getVerifierId(verifierAddress)

  return submitBulkClaimFor({
    user: params.user,
    context: params.context,
    verifierId,
    verifierAddress,
  })
}

export async function signHasSubmittedIssueProofSingle(params: {
  user: Address
  validitySeconds?: number
}): Promise<SignedProofResult> {
  if (
    !XP_ORACLE_NAME ||
    !XP_ORACLE_VERSION ||
    !XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN]
  ) {
    throw new Error('Oracle env not configured')
  }

  // For single claims, we check if user has submitted at least 1 issue
  const issueCount = BigInt(1)
  const contextHash = keccak256(
    defaultAbiCoder.encode(['uint256'], [issueCount.toString()])
  ) as Hex

  const verifierAddress = HAS_SUBMITTED_ISSUE_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address

  // For single verifiers, we need to use the actual XP amount from the contract
  const xpAmount = await fetchVerifierXp(verifierAddress)

  const { validAfter, validBefore, signature } = await signOracleProof({
    user: params.user,
    verifier: verifierAddress,
    contextHash,
    xpAmount, // Use actual XP amount for single verifiers
    validitySeconds: params.validitySeconds,
  })

  // Context format for single verifiers: (issueCount, xpAmount, validAfter, validBefore, signature)
  const context = defaultAbiCoder.encode(
    ['uint256', 'uint256', 'uint256', 'uint256', 'bytes'],
    [
      issueCount.toString(), // User has submitted at least 1 issue
      xpAmount.toString(), // Use actual XP amount
      validAfter.toString(),
      validBefore.toString(),
      signature,
    ]
  ) as Hex

  return {
    validAfter,
    validBefore,
    signature,
    context,
  }
}

export async function submitHasSubmittedIssueClaimForSingle(params: {
  user: Address
  context: Hex
}): Promise<{ txHash: Hex }> {
  const twChain =
    process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? arbitrum : sepolia
  const account = await createSignerAccount()

  const contractAddress = XP_MANAGER_ADDRESSES[XP_ORACLE_CHAIN] as Address

  const verifierAddress = HAS_SUBMITTED_ISSUE_VERIFIER_ADDRESSES[
    XP_ORACLE_CHAIN
  ] as Address
  const verifierId = getVerifierId(verifierAddress)
  if (!contractAddress) throw new Error('XP Manager address missing for chain')

  const contract = getContract({
    client: serverClient,
    chain: twChain,
    address: contractAddress,
    abi: XP_MANAGER_ABI as any,
  })

  // Pre-validate the oracle proof to avoid on-chain revert
  try {
    const [issueCount, xpAmount, validAfter, validBefore, signature] =
      defaultAbiCoder.decode(
        ['uint256', 'uint256', 'uint256', 'uint256', 'bytes'],
        params.context
      ) as any

    const oracleAddress = XP_ORACLE_ADDRESSES[XP_ORACLE_CHAIN] as Address
    const verifierAddress = HAS_SUBMITTED_ISSUE_VERIFIER_ADDRESSES[
      XP_ORACLE_CHAIN
    ] as Address
    const contextHash = keccak256(
      defaultAbiCoder.encode(['uint256'], [issueCount])
    ) as Hex

    const oracleContract = getContract({
      client: serverClient,
      chain: twChain,
      address: oracleAddress,
      abi: XP_ORACLE_ABI as any,
    })

    const ok = (await readContract({
      contract: oracleContract,
      method: 'verifyProof',
      params: [
        {
          user: params.user,
          verifier: verifierAddress,
          contextHash,
          xpAmount: xpAmount.toString(),
          validAfter: validAfter.toString(),
          validBefore: validBefore.toString(),
        },
        signature,
      ],
    })) as boolean

    if (!ok) {
      // Try to recover signer for additional context
      const proofForRecovery = {
        user: params.user,
        verifier: verifierAddress,
        contextHash,
        xpAmount: xpAmount.toString(),
        validAfter: validAfter.toString(),
        validBefore: validBefore.toString(),
      }
      let recovered: string | undefined
      try {
        recovered = ethersUtils.verifyTypedData(
          {
            name: XP_ORACLE_NAME,
            version: XP_ORACLE_VERSION,
            chainId: Number(XP_ORACLE_CHAIN_ID),
            verifyingContract: oracleAddress,
          } as any,
          {
            Proof: [
              { name: 'user', type: 'address' },
              { name: 'verifier', type: 'address' },
              { name: 'contextHash', type: 'bytes32' },
              { name: 'xpAmount', type: 'uint256' },
              { name: 'validAfter', type: 'uint256' },
              { name: 'validBefore', type: 'uint256' },
            ],
          } as any,
          proofForRecovery as any,
          signature as Hex
        )
      } catch {}

      throw new Error(
        `Error - Invalid oracle proof\n\ncontract: ${contractAddress}\nchainId: ${twChain.id}` +
          (recovered ? `\nrecoveredSigner: ${recovered}` : '')
      )
    }
  } catch (e) {
    // Bubble up decode/verify errors to the API layer
    throw e as Error
  }

  const transaction = prepareContractCall({
    contract,
    method: 'claimXPFor' as string,
    params: [params.user, verifierId, params.context],
  })

  const { transactionHash } = await sendTransaction({
    account,
    transaction,
  })

  return { txHash: transactionHash as Hex }
}
