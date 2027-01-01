import { DEFAULT_CHAIN_V5, HATS_ADDRESS } from 'const/config'
import { TEAM_CREATOR_V2_PASSTHROUGH_MODULE_PATCHED_ADDRESSES } from 'const/teams'
import { ethers } from 'ethers'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { readContract } from 'thirdweb'
import { useCitizen } from '@/lib/citizen/useCitizen'
import {
  buildAddRoleTx,
  buildRemoveRoleTx,
  getRoleLabel,
  isManagerHat,
  isValidEthereumAddress,
  requiresSafeTx,
  toHatIdHex,
  wouldRemoveLastManager,
} from '@/lib/hats/teamRoles'
import useHatNames from '@/lib/hats/useHatNames'
import useUniqueHatWearers from '@/lib/hats/useUniqueHatWearers'
import { fetchFromIPFSWithFallback } from '@/lib/ipfs/gateway'
import { DEFAULT_SAFE_TX_GAS } from '@/lib/safe/executionGas'
import { safeErrorText } from '@/lib/safe/transactionSummary'
import useSafe from '@/lib/safe/useSafe'
import { getChainSlug } from '@/lib/thirdweb/chain'
import HatsABI from '../../const/abis/Hats.json'
import SiteDialog from '../layout/SiteDialog'
import StandardButton from '../layout/StandardButton'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './TeamManageMembers.module.css'

type TeamManageMembersProps = {
  account: any
  /** Undefined while they load, null when they didn't. */
  hats: any[] | null | undefined
  hatsContract: any
  teamContract: any
  teamId: string
  selectedChain: any
  multisigAddress: string
  adminHatId: string
  managerHatId: any
  isSuperManager?: boolean
}

type TeamManageMembersModalProps = TeamManageMembersProps & {
  setEnabled: (enabled: boolean) => void
}

const shortAddress = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`

const NOT_SENT =
  "The request wasn't sent. Check that this wallet is one of the treasury's signers, then try again."

function HatOption({ hat, managerHatId }: any) {
  const [ipfsName, setIpfsName] = useState<string>()

  useEffect(() => {
    let active = true
    async function getHatMetadata() {
      try {
        const data = await fetchFromIPFSWithFallback(hat.details)
        if (active) setIpfsName(data?.data?.name)
      } catch {
        // Fall back to deterministic label from getRoleLabel.
      }
    }
    if (hat?.details) getHatMetadata()
    return () => {
      active = false
    }
  }, [hat?.details])

  return <option value={hat.id}>{getRoleLabel(hat.id, { managerHatId, ipfsName })}</option>
}

function TeamMember({
  account,
  wearer,
  selectedChain,
  hatsContract,
  teamContract,
  teamId,
  queueSafeTx,
  onSentToSigners,
  managerHatId,
  adminHatId,
  managerCount,
}: any) {
  const hatNames = useHatNames(hatsContract, wearer.hatIds)
  const citizenNFT = useCitizen(selectedChain, undefined, wearer.address)
  const chainSlug = getChainSlug(selectedChain)
  const [removingHat, setRemovingHat] = useState<string | null>(null)
  const [confirmingHat, setConfirmingHat] = useState<string | null>(null)
  const [keptHat, setKeptHat] = useState<string | null>(null)
  const [promoting, setPromoting] = useState<boolean>(false)

  const citizenName = citizenNFT?.metadata?.name
  const name = citizenName || shortAddress(wearer.address)

  // Whether this member already wears the manager hat (so we can offer to
  // promote members who don't). Comparing against the team's manager hat id
  // is deterministic and doesn't depend on IPFS metadata.
  const isAlreadyManager = wearer.hatIds?.some((hatId: string) => isManagerHat(hatId, managerHatId))

  async function promoteToManager() {
    if (managerHatId == null) return toast.error("The Manager role hasn't loaded. Reload the page.")
    setPromoting(true)
    try {
      const tx = buildAddRoleTx({
        hatId: toHatIdHex(managerHatId),
        memberAddress: wearer.address,
        managerHatId,
        adminHatId,
        hatsAddress: HATS_ADDRESS,
      })
      const iface = new ethers.utils.Interface(HatsABI)
      const txData = iface.encodeFunctionData(tx.functionName, tx.args)

      // Granting the manager hat is always admin-gated, so it routes through
      // the team Safe (queued for signers to execute).
      if (tx.routing === 'safe') {
        await queueSafeTx({ to: tx.to, data: txData, value: '0', safeTxGas: DEFAULT_SAFE_TX_GAS })
        onSentToSigners()
      } else {
        await account?.sendTransaction({ to: tx.to, data: txData, value: '0', gas: 1000000 })
        toast.success(`${name} is now a manager.`)
      }
    } catch (err) {
      console.log(err)
      toast.error(safeErrorText(err) ?? NOT_SENT)
    } finally {
      setPromoting(false)
    }
  }

  async function removeRole(hatId: string) {
    setConfirmingHat(null)
    setRemovingHat(hatId)
    let routing: string | undefined
    try {
      const v2TeamCreatorPatchedPassthroughModuleAddress =
        TEAM_CREATOR_V2_PASSTHROUGH_MODULE_PATCHED_ADDRESSES?.[chainSlug]?.[teamId]

      let memberHatPassthroughModuleAddress: any = ''
      if (v2TeamCreatorPatchedPassthroughModuleAddress) {
        memberHatPassthroughModuleAddress = v2TeamCreatorPatchedPassthroughModuleAddress
      } else {
        memberHatPassthroughModuleAddress = await readContract({
          contract: teamContract,
          method: 'memberPassthroughModule' as string,
          params: [teamId],
        })
      }

      const tx = buildRemoveRoleTx({
        hatId,
        wearerAddress: wearer.address,
        managerHatId,
        adminHatId,
        hatsAddress: HATS_ADDRESS,
        memberPassthroughModuleAddress: memberHatPassthroughModuleAddress,
      })
      routing = tx.routing

      const iface = new ethers.utils.Interface(HatsABI)
      const txData = iface.encodeFunctionData(tx.functionName, tx.args)

      if (tx.routing === 'safe') {
        await queueSafeTx({
          to: tx.to,
          data: txData,
          value: '0',
          safeTxGas: DEFAULT_SAFE_TX_GAS,
        })
        onSentToSigners()
      } else {
        await account?.sendTransaction({
          to: tx.to,
          data: txData,
          value: '0',
          gas: 1000000,
        })
        toast.success('Role removed. The list updates in a few minutes.')
      }
    } catch (err) {
      console.log(err)
      toast.error(
        safeErrorText(err) ??
          (routing === 'safe' ? NOT_SENT : "The role wasn't removed. Try again.")
      )
    } finally {
      setRemovingHat(null)
    }
  }

  const askToRemove = (hatId: string) => {
    // Guard: never allow a team to be left with zero managers.
    // A team with no manager can no longer manage its own roles
    // (only the manager hat or Safe owner can), so it would need
    // super-manager intervention to recover.
    if (wouldRemoveLastManager(hatId, managerHatId, managerCount ?? 0)) {
      return toast.error('This is the only manager. Make someone else a manager first.')
    }
    // Removing a manager has consequences, so ask first.
    if (isManagerHat(hatId, managerHatId)) return setConfirmingHat(hatId)
    removeRole(hatId)
  }

  return (
    <li>
      <h3 className={styles.name}>{name}</h3>
      {citizenName && <p className={styles.address}>{shortAddress(wearer.address)}</p>}
      <ul className={styles.roles}>
        {wearer.hatIds.map((hatId: string) => {
          const label = getRoleLabel(hatId, {
            managerHatId,
            ipfsName: hatNames?.find((hat: any) => hat.hatId === hatId)?.name,
          })
          return (
            <li key={hatId}>
              {confirmingHat === hatId ? (
                <div className={styles.confirm}>
                  <p>
                    Remove {name} as a manager? They lose administrative access once the
                    treasury&rsquo;s signers approve it.
                  </p>
                  <div className={styles.buttons}>
                    <button type="button" className={form.small} onClick={() => removeRole(hatId)}>
                      Remove manager
                    </button>
                    <button
                      type="button"
                      autoFocus
                      className={form.small}
                      onClick={() => {
                        setConfirmingHat(null)
                        setKeptHat(hatId)
                      }}
                    >
                      Keep manager
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <span>{label}</span>
                  <button
                    type="button"
                    autoFocus={keptHat === hatId}
                    className={form.quiet}
                    disabled={removingHat === hatId}
                    onClick={() => askToRemove(hatId)}
                    aria-label={`Remove the ${label} role from ${name}`}
                  >
                    {removingHat === hatId ? 'Removing…' : 'Remove'}
                  </button>
                </>
              )}
            </li>
          )
        })}
      </ul>

      {!isAlreadyManager && (
        <button
          type="button"
          onClick={promoteToManager}
          disabled={promoting}
          className={form.small}
        >
          {promoting ? 'Sending to the signers…' : 'Make manager'}
        </button>
      )}
    </li>
  )
}

function TeamManageMembersModal({
  account,
  hats,
  hatsContract,
  teamContract,
  teamId,
  selectedChain,
  multisigAddress,
  adminHatId,
  managerHatId,
  isSuperManager,
  setEnabled,
}: TeamManageMembersModalProps) {
  const reversedHats = (hats ?? []).slice().reverse()

  const uniqueWearers = useUniqueHatWearers(hats)

  // How many distinct wallets currently wear the manager hat. Used to block
  // removing the last manager (which would lock the team out of role management).
  const managerCount = useMemo(() => {
    if (!uniqueWearers) return 0
    return uniqueWearers.filter((w: any) =>
      w.hatIds?.some((id: string) => isManagerHat(id, managerHatId))
    ).length
  }, [uniqueWearers, managerHatId])

  const [adding, setAdding] = useState(false)
  const [sentToSigners, setSentToSigners] = useState(false)
  const [newMemberAddress, setNewMemberAddress] = useState<string>('')
  const [leftAddress, setLeftAddress] = useState(false)
  const [pickedHatId, setPickedHatId] = useState<string>()
  // The roles can load after this opens, so the first one is not known at the start.
  const selectedHatId = pickedHatId ?? reversedHats[0]?.id

  const { queueSafeTx } = useSafe(multisigAddress)

  const isValidAddress = isValidEthereumAddress(newMemberAddress)
  const addressProblem = leftAddress && !!newMemberAddress && !isValidAddress

  const safeNetwork = process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 'arb1' : 'sep'
  const safeUrl = `https://app.safe.global/home?safe=${safeNetwork}:${multisigAddress}`

  const isPrivilegedSelection = requiresSafeTx(selectedHatId, managerHatId, adminHatId)

  const onSentToSigners = () => {
    setSentToSigners(true)
    toast.success('Sent to the signers.')
  }

  const closeForm = () => {
    setAdding(false)
    setNewMemberAddress('')
    setLeftAddress(false)
  }

  const addMember = async () => {
    if (!isValidEthereumAddress(newMemberAddress))
      return toast.error("That isn't a wallet address.")
    if (!selectedHatId) return toast.error("The roles haven't loaded. Reload the page.")

    const tx = buildAddRoleTx({
      hatId: selectedHatId,
      memberAddress: newMemberAddress,
      managerHatId,
      adminHatId,
      hatsAddress: HATS_ADDRESS,
    })

    const iface = new ethers.utils.Interface(HatsABI)
    const txData = iface.encodeFunctionData(tx.functionName, tx.args)

    try {
      if (tx.routing === 'safe') {
        await queueSafeTx({
          to: tx.to,
          data: txData,
          value: '0',
          safeTxGas: DEFAULT_SAFE_TX_GAS,
        })
        onSentToSigners()
      } else {
        await account?.sendTransaction({
          to: tx.to,
          data: txData,
          value: '0',
          gas: 1000000,
        })
        toast.success('Role given. The list updates in a few minutes.')
      }
      closeForm()
    } catch (err: any) {
      console.log(err?.message)
      toast.error(
        safeErrorText(err) ??
          (tx.routing === 'safe' ? NOT_SENT : "The role wasn't given. Try again.")
      )
    }
  }

  const wearers = uniqueWearers?.filter((w: any) => w?.address) ?? []

  return (
    <SiteDialog
      id="team-manage-members-modal"
      title={adding ? 'Add a member' : 'Manage team'}
      intro={
        adding
          ? undefined
          : "Members' roles change right away. Manager changes need the approval of the treasury's signers."
      }
      onClose={() => setEnabled(false)}
      footer={
        adding ? (
          <div className={form.actions}>
            <PrivyWeb3Button
              id="team-add-member"
              requiredChain={DEFAULT_CHAIN_V5}
              label={isPrivilegedSelection ? 'Send to the signers' : 'Add member'}
              action={addMember}
              isDisabled={!isValidAddress}
            />
            <button type="button" className={home.ghost} onClick={closeForm}>
              Back
            </button>
          </div>
        ) : (
          reversedHats.length > 0 && (
            <button
              type="button"
              className={`${home.button} ${styles.full}`}
              onClick={() => setAdding(true)}
            >
              Add a member
            </button>
          )
        )
      }
    >
      {adding ? (
        <form
          className={form.form}
          onSubmit={(e) => {
            e.preventDefault()
            // The button also connects the wallet and switches the network when needed.
            document.getElementById('team-add-member')?.click()
          }}
        >
          <div>
            <label className={form.label} htmlFor="new-member-role">
              Role
            </label>
            <select
              id="new-member-role"
              className={form.field}
              onChange={({ target }) => setPickedHatId(target.value)}
              value={selectedHatId}
              aria-describedby="new-member-role-note"
            >
              {reversedHats.map((hat: any) => (
                <HatOption key={hat.id} hat={hat} managerHatId={managerHatId} />
              ))}
            </select>
            <p id="new-member-role-note" className={form.hint}>
              {isPrivilegedSelection
                ? "Managers get full administrative access. The treasury's signers have to approve it before it takes effect."
                : 'Members get standard access. To give someone full administrative access, choose Manager.'}
            </p>
          </div>

          <div>
            <label className={form.label} htmlFor="new-member-address">
              Wallet address
            </label>
            <input
              id="new-member-address"
              className={form.field}
              placeholder="0x…"
              autoComplete="off"
              spellCheck={false}
              value={newMemberAddress}
              onChange={({ target }) => setNewMemberAddress(target.value.trim())}
              onBlur={() => setLeftAddress(true)}
              aria-invalid={addressProblem}
              aria-describedby="new-member-address-note"
            />
            <div id="new-member-address-note" aria-live="polite">
              {addressProblem && (
                <p className={form.error}>
                  Enter the full wallet address: 0x and 40 more characters.
                </p>
              )}
            </div>
          </div>
          <button type="submit" hidden />
        </form>
      ) : (
        <>
          {sentToSigners && (
            <div className={`${form.notice} ${styles.sent}`} data-tone="good" role="status">
              <p>
                Sent to the treasury&rsquo;s signers. It takes effect once they sign and execute it,
                here in the treasury or{' '}
                <a href={safeUrl} target="_blank" rel="noopener noreferrer">
                  in the Safe app
                </a>
                .
              </p>
            </div>
          )}

          {isSuperManager && (
            <div className={`${form.notice} ${styles.sent}`}>
              <p>
                You have super manager access. Manager changes go to the treasury, and an authorized
                signer has to sign them.
              </p>
            </div>
          )}

          {wearers.length > 0 ? (
            <ul className={styles.members}>
              {wearers.map((wearer: any) => (
                <TeamMember
                  key={wearer.address}
                  account={account}
                  wearer={wearer}
                  selectedChain={selectedChain}
                  hatsContract={hatsContract}
                  teamContract={teamContract}
                  teamId={teamId}
                  queueSafeTx={queueSafeTx}
                  onSentToSigners={onSentToSigners}
                  managerHatId={managerHatId}
                  adminHatId={adminHatId}
                  managerCount={managerCount}
                />
              ))}
            </ul>
          ) : (
            <p role="status">
              {hats === null
                ? "The team didn't load. Reload the page to try again."
                : hats && (uniqueWearers || hats.length === 0)
                ? 'Nobody has a role yet.'
                : 'Loading the team…'}
            </p>
          )}
        </>
      )}
    </SiteDialog>
  )
}

export default function TeamManageMembers(props: TeamManageMembersProps) {
  const [manageMembersModalEnabled, setManagerModalEnabled] = useState(false)

  return (
    <div>
      {manageMembersModalEnabled && (
        <TeamManageMembersModal {...props} setEnabled={setManagerModalEnabled} />
      )}
      <StandardButton onClick={() => setManagerModalEnabled(true)}>Manage team</StandardButton>
    </div>
  )
}
