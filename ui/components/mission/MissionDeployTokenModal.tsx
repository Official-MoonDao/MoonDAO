import JBV5Controller from 'const/abis/JBV5Controller.json'
import { DEFAULT_CHAIN_V5, JBV5_CONTROLLER_ADDRESS } from 'const/config'
import { ethers } from 'ethers'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { keccak256 } from 'thirdweb'
import { DEFAULT_SAFE_TX_GAS } from '@/lib/safe/executionGas'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { toUtf8Bytes } from 'ethers/lib/utils'
import ConditionCheckbox from '../layout/ConditionCheckbox'
import Input from '../layout/Input'
import SiteDialog from '../layout/SiteDialog'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'

export type MissionDeployTokenModalProps = {
  setEnabled: (enabled: boolean) => void
  chainSlug: string
  isTeamSigner: boolean
  queueSafeTx: any
  lastSafeTxExecuted: boolean | null
  mission: any
  teamMutlisigAddress: string
}

export default function MissionDeployTokenModal({
  setEnabled,
  isTeamSigner,
  queueSafeTx,
  lastSafeTxExecuted,
  mission,
  teamMutlisigAddress,
}: MissionDeployTokenModalProps) {
  const router = useRouter()
  const account = useActiveAccount()

  const [agreedToTokenNotSecurity, setAgreedToTokenNotSecurity] = useState(false)

  const [sentTxToSafe, setSentTxToSafe] = useState(false)
  const [error, setError] = useState('')

  const [token, setToken] = useState({
    name: '',
    symbol: '',
  })

  async function deployToken() {
    setError('')
    if (!account) {
      console.error('No account available')
      return
    }

    if (!isTeamSigner) {
      setError('Only a signer of your team’s Safe can do this. Ask one of them to add you.')
      return
    }

    if (!agreedToTokenNotSecurity) {
      setError('Tick the box above first.')
      return
    }

    if (
      !token.name ||
      !token.symbol ||
      token.name.trim().length === 0 ||
      token.symbol.trim().length === 0
    ) {
      setError('Enter a name and a symbol for the token.')
      return
    }

    try {
      const iface = new ethers.utils.Interface(JBV5Controller.abi)
      const txData = iface.encodeFunctionData('deployERC20For', [
        mission?.projectId,
        token.name,
        token.symbol,
        keccak256(toUtf8Bytes(`${mission?.projectId}-${Date.now()}`)),
      ])
      await queueSafeTx({
        to: JBV5_CONTROLLER_ADDRESS,
        data: txData,
        value: '0',
        safeTxGas: DEFAULT_SAFE_TX_GAS,
      })
      setSentTxToSafe(true)
    } catch (error) {
      setError(
        'The token request didn’t go through. Check that your wallet has ETH for the network fee, then try again.'
      )
      console.error('Error deploying token:', error)
    }
  }

  useEffect(() => {
    if (lastSafeTxExecuted) {
      router.reload()
    }
  }, [lastSafeTxExecuted])

  const close = () => setEnabled(false)

  if (sentTxToSafe) {
    return (
      <SiteDialog
        id="mission-deploy-token-modal"
        title="Create the mission’s token"
        onClose={close}
      >
        <p role="status">
          One more step: run the transaction from your team’s Safe. The token exists once it goes
          through.
        </p>
        <div className={`${form.actions} mt-6`}>
          <a
            href={`https://app.safe.global/transactions/history?safe=${
              process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 'arb1' : 'sep'
            }:${teamMutlisigAddress}`}
            className={home.button}
            target="_blank"
            rel="noreferrer"
          >
            Open the Safe
          </a>
          <button type="button" className={home.ghost} onClick={close}>
            Close
          </button>
        </div>
      </SiteDialog>
    )
  }

  return (
    <SiteDialog
      id="mission-deploy-token-modal"
      title="Create the mission’s token"
      intro="An ERC-20 token people can trade. Choose its name and symbol."
      onClose={close}
    >
      <div className={form.form}>
        <Input
          id="mission-token-name"
          label="Token name"
          value={token.name}
          onChange={(e) => {
            const name = e.target.value
            setToken((prev) => ({ ...prev, name }))
          }}
          maxLength={32}
          formatNumbers={false}
        />
        <Input
          id="mission-token-symbol"
          label="Token symbol"
          placeholder="Up to 8 characters"
          value={token.symbol}
          onChange={(e) => {
            const symbol = e.target.value.toUpperCase()
            setToken((prev) => ({ ...prev, symbol }))
          }}
          maxLength={8}
          formatNumbers={false}
        />
        <ConditionCheckbox
          id="token-security-checkbox"
          label={
            <>
              I acknowledge that this token is not a security, carries no profit expectation, and I
              accept all{' '}
              <a
                className="underline"
                href="/docs/Launchpad/Launchpad-Disclaimer"
                target="_blank"
                rel="noreferrer"
              >
                risks
              </a>{' '}
              associated with participation in the MoonDAO Launchpad.
            </>
          }
          agreedToCondition={agreedToTokenNotSecurity}
          setAgreedToCondition={setAgreedToTokenNotSecurity}
        />
        {error && (
          <p role="alert" className={form.notice} data-tone="bad">
            {error}
          </p>
        )}
        <PrivyWeb3Button
          requiredChain={DEFAULT_CHAIN_V5}
          className="w-full"
          label="Send to the team’s Safe"
          action={deployToken}
          isDisabled={
            sentTxToSafe ||
            !agreedToTokenNotSecurity ||
            token.name.trim().length === 0 ||
            token.symbol.trim().length === 0
          }
        />
      </div>
    </SiteDialog>
  )
}
