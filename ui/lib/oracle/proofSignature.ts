import { utils, type TypedDataDomain, type TypedDataField } from 'ethers'

type Address = `0x${string}`
type Hex = `0x${string}`

export type TypedProof = {
  domain: TypedDataDomain
  types: Record<string, TypedDataField[]>
  value: Record<string, unknown>
}

export type ProofSigner = {
  address: Address
  sign: (proof: TypedProof) => Promise<Hex>
}

/** Signs, then confirms the signature recovers to the signer's own address. */
async function signAndVerify(signer: ProofSigner, proof: TypedProof): Promise<Hex> {
  const signature = await signer.sign(proof)
  const recovered = utils.verifyTypedData(proof.domain, proof.types, proof.value, signature)
  if (recovered.toLowerCase() !== signer.address.toLowerCase()) {
    throw new Error(`Proof was signed by ${recovered}, expected ${signer.address}`)
  }
  return signature
}

/**
 * Signs a proof the XP oracle will accept. The oracle only accepts signers on
 * its own list, so each signer is checked against it before it signs.
 *
 * `fallback` is used only when `primary` fails to sign. It has its own address,
 * which the oracle may not list even though it lists the primary's.
 */
export async function signProofAsAuthorized({
  primary,
  fallback,
  assertAuthorized,
  proof,
}: {
  primary: ProofSigner
  fallback?: () => ProofSigner
  assertAuthorized: (address: Address) => Promise<void>
  proof: TypedProof
}): Promise<Hex> {
  await assertAuthorized(primary.address)
  try {
    return await signAndVerify(primary, proof)
  } catch (error) {
    if (!fallback) throw error
    console.error('XP proof signing failed, trying the fallback key:', error)
  }
  const signer = fallback()
  await assertAuthorized(signer.address)
  return signAndVerify(signer, proof)
}
