import { getL2Network, EthBridger, Erc20Bridger } from '@arbitrum/sdk'
import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from '@headlessui/react'
import { ChevronUpDownIcon } from '@heroicons/react/24/outline'
import { useWallets } from '@privy-io/react-auth'
import ERC20ABI from 'const/abis/ERC20.json'
import { ethers } from 'ethers'
import Image from 'next/image'
import { useContext, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { getContract, readContract } from 'thirdweb'
import { useActiveAccount, useActiveWallet } from 'thirdweb/react'
import { EIP1193 } from 'thirdweb/wallets'
import { getWalletEthersProvider } from '../../lib/privy/getWalletEthersProvider'
import PrivyWalletContext from '../../lib/privy/privy-wallet-context'
import {
  BRIDGE_TOKENS,
  BridgeTokenId,
  bridgeTokenById,
  buildUsdcBurnCall,
  CctpFeeTier,
  fetchUsdcBridgeFee,
  formatUsdcUnits,
  parseUsdcUnits,
  quoteUsdcForwardBurn,
  USDC_BURN_WITH_HOOK_ABI,
} from '@/lib/bridge/usdcCctp'
import { arbitrum, ethereum } from '@/lib/rpc/chains'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import client from '@/lib/thirdweb/client'
import { CCTP_V2, MOONEY_ADDRESSES, USDC_ADDRESSES, USDC_DECIMALS } from '../../const/config'
import Input from '../layout/Input'
import styles from '../mooney/MooneyTrade.module.css'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'

export default function ArbitrumBridge() {
  const account = useActiveAccount()
  const wallet = useActiveWallet()
  const address = account?.address
  const { selectedChain, setSelectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const { selectedWallet } = useContext(PrivyWalletContext)
  const { wallets } = useWallets()
  const [amount, setAmount] = useState<any>(0)
  const [inputToken, setInputToken] = useState<BridgeTokenId>('mooney')
  const bridgeType = 'deposit'
  const [nativeBalance, setNativeBalance] = useState<any>(0)
  const [ethMooneyBalance, setEthMooneyBalance] = useState<any>()
  const [ethUsdcBalance, setEthUsdcBalance] = useState<string>('0')
  const [usdcFeeTier, setUsdcFeeTier] = useState<CctpFeeTier | null>(null)
  const [usdcFeeError, setUsdcFeeError] = useState(false)
  const [isEOA, setIsEOA] = useState(false)
  const [arbMooneyBalance, setArbMooneyBalance] = useState<any>()
  const [balance, setBalance] = useState(0)
  const [skipNetworkCheck, setSkipNetworkCheck] = useState(false)
  const { effectiveGasPrice, maxFeePerGas } = useGasPrice(ethereum)

  async function approveMooney(signer: any, erc20Bridger: any) {
    const mooneyContract = getContract({
      client,
      address: MOONEY_ADDRESSES['ethereum'],
      abi: ERC20ABI as any,
      chain: ethereum,
    })
    const allowance = await readContract({
      contract: mooneyContract,
      method: 'allowance',
      params: [wallets[selectedWallet]?.address, '0xa3A7B6F88361F48403514059F1F16C8E78d60EeC'],
    })

    if (ethers.utils.parseEther(amount).gt(allowance)) {
      //approve mooney
      const approveTx = await erc20Bridger.approveToken({
        l1Signer: signer,
        erc20L1Address: MOONEY_ADDRESSES['ethereum'],
      })
      const approveReceipt = await approveTx.wait()
      toast.success('Approved MOONEY.')
      return approveReceipt
    }
  }

  async function depositEth() {
    const l2Network = await getL2Network(arbitrum.id)
    const ethBridger = new EthBridger(l2Network)
    const provider = await getWalletEthersProvider(wallets[selectedWallet])
    const signer = provider.getSigner()
    const depositTx = await ethBridger.deposit({
      amount: ethers.utils.parseEther(amount),
      l1Signer: signer,
    })
    const depositReceipt = await depositTx.wait()
    toast.success('Your ETH has been bridged to Arbitrum. Please wait up to 15 minutes.', {
      duration: 10000,
    })
    return depositReceipt
  }

  useEffect(() => {
    async function checkIsEOA() {
      if (!wallets[selectedWallet]) return
      const provider = await getWalletEthersProvider(wallets[selectedWallet])
      // Get the code at the given address
      if (provider && address) {
        const code = await provider.getCode(address)
        // An EOA will have an empty code (0x)
        setIsEOA(code === '0x')
      }
    }
    checkIsEOA()
  }, [address, wallets])

  async function withdrawEth() {
    const l2Network = await getL2Network(arbitrum.id)
    const ethBridger = new EthBridger(l2Network)
    const provider = await getWalletEthersProvider(wallets[selectedWallet])
    const signer = provider.getSigner()
    const withdrawTx = await ethBridger.withdraw({
      amount: ethers.utils.parseEther(amount),
      l2Signer: signer,
      destinationAddress: wallets[selectedWallet]?.address,
      from: wallets[selectedWallet]?.address,
    })
    const withdrawReceipt = await withdrawTx.wait()
    toast.success('Your ETH has been withdrawn from Arbitrum. Please wait up to 7 days.', {
      duration: 10000,
    })
    return withdrawReceipt
  }
  async function depositMooney() {
    if (!wallet) return
    const l2Network = await getL2Network(arbitrum.id)
    const erc20Bridger = new Erc20Bridger(l2Network)
    const provider = await getWalletEthersProvider(wallets[selectedWallet])
    const signer = provider.getSigner()
    const l2Provider = new ethers.providers.JsonRpcProvider(
      `https://42161.rpc.thirdweb.com/${process.env.NEXT_PUBLIC_THIRDWEB_CLIENT_ID}`
    )
    //get allowance
    await approveMooney(signer, erc20Bridger)
    //deposit mooney
    const depositTx = await erc20Bridger.deposit({
      amount: ethers.utils.parseEther(amount),
      erc20L1Address: MOONEY_ADDRESSES['ethereum'],
      l1Signer: signer,
      l2Provider,
    })
    const depositReceipt = await depositTx.wait()
    toast.success('Your MOONEY has been bridged to Arbitrum. Please wait up to 15 minutes.', {
      duration: 10000,
    })
    return depositReceipt
  }
  async function withdrawMooney() {
    const l2Network = await getL2Network(arbitrum.id)
    const erc20Bridger = new Erc20Bridger(l2Network)
    const provider = await getWalletEthersProvider(wallets[selectedWallet])
    const signer = provider.getSigner()

    //withdraw mooney
    const withdrawTx = await erc20Bridger.withdraw({
      amount: ethers.utils.parseEther(amount),
      destinationAddress: wallets[selectedWallet]?.address,
      erc20l1Address: MOONEY_ADDRESSES['ethereum'],
      l2Signer: signer,
    })
    const withdrawReceipt = await withdrawTx.wait()
    toast.success('Your MOONEY has been withdrawn from Arbitrum. Please wait up to 7 days.', {
      duration: 10000,
    })
    return withdrawReceipt
  }

  async function depositUsdc() {
    const payAmount = parseUsdcUnits(String(amount))
    if (payAmount === null || payAmount <= 0n) {
      toast.error('Enter a USDC amount.')
      return
    }
    const tier = await fetchUsdcBridgeFee()
    setUsdcFeeTier(tier)
    setUsdcFeeError(false)
    const quote = quoteUsdcForwardBurn(payAmount, tier)
    if (!quote) {
      toast.error('Amount is below the USDC bridge fee.')
      return
    }

    const provider = await getWalletEthersProvider(wallets[selectedWallet])
    const signer = provider.getSigner()
    const recipient = await signer.getAddress()
    const usdc = new ethers.Contract(USDC_ADDRESSES.ethereum, ERC20ABI, signer)
    const allowance = await usdc.allowance(recipient, CCTP_V2.tokenMessenger)
    if (allowance.lt(quote.payAmount.toString())) {
      const approveTx = await usdc.approve(CCTP_V2.tokenMessenger, quote.payAmount.toString())
      await approveTx.wait()
      toast.success('Approved USDC.')
    }

    const call = buildUsdcBurnCall({
      payAmount: quote.payAmount,
      maxFee: quote.maxFee,
      recipient,
    })
    const messenger = new ethers.Contract(call.tokenMessenger, USDC_BURN_WITH_HOOK_ABI, signer)
    const burnTx = await messenger.depositForBurnWithHook(...call.args)
    await burnTx.wait()
    toast.success(
      'Your USDC is bridging to Arbitrum. Native USDC should arrive in a few minutes.',
      { duration: 10000 }
    )
    return burnTx
  }

  async function temporarilySkipNetworkCheck() {
    setSkipNetworkCheck(true)
    setTimeout(() => {
      setSkipNetworkCheck(false)
    }, 100)
  }

  function TokenSymbol({
    token = inputToken,
    className,
  }: {
    token?: BridgeTokenId
    className?: string
  }) {
    const meta = bridgeTokenById(token)
    return <Image src={meta.icon} width={20} height={20} alt="" className={className} />
  }

  useEffect(() => {
    async function getEthMooneyBalance() {
      const mooneyContract = getContract({
        client,
        address: MOONEY_ADDRESSES['ethereum'],
        abi: ERC20ABI as any,
        chain: ethereum,
      })
      try {
        const balance = await readContract({
          contract: mooneyContract,
          method: 'balanceOf',
          params: [address],
        })
        setEthMooneyBalance(ethers.utils.formatEther(balance.toString()))
      } catch (err) {
        console.error(err)
      }
    }
    async function getArbMooneyBalance() {
      const mooneyContract = getContract({
        client,
        address: MOONEY_ADDRESSES['arbitrum'],
        abi: ERC20ABI as any,
        chain: arbitrum,
      })
      try {
        const balance = await readContract({
          contract: mooneyContract,
          method: 'balanceOf',
          params: [address],
        })
        setArbMooneyBalance(ethers.utils.formatEther(balance.toString()))
      } catch (err) {
        console.error(err)
      }
    }
    async function getEthUsdcBalance() {
      const usdcContract = getContract({
        client,
        address: USDC_ADDRESSES.ethereum,
        abi: ERC20ABI as any,
        chain: ethereum,
      })
      try {
        const balance = await readContract({
          contract: usdcContract,
          method: 'balanceOf',
          params: [address],
        })
        setEthUsdcBalance(ethers.utils.formatUnits(balance.toString(), USDC_DECIMALS))
      } catch (err) {
        console.error(err)
      }
    }

    if (address) {
      getEthMooneyBalance()
      getArbMooneyBalance()
      getEthUsdcBalance()
    }
  }, [address, selectedChain])

  useEffect(() => {
    async function getEthBalance() {
      if (!wallet) return
      const provider = EIP1193.toProvider({
        wallet,
        chain: ethereum,
        client,
      })
      try {
        const balanceHex = await provider.request({
          method: 'eth_getBalance',
          params: [address, 'latest'],
        })
        const balance = ethers.utils.formatEther(balanceHex)
        setNativeBalance(balance)
      } catch (err) {
        console.error(err)
      }
    }

    if (address) {
      getEthBalance()
    }
  }, [address, wallets, inputToken])

  useEffect(() => {
    if (inputToken === 'eth') {
      setBalance(nativeBalance)
    } else if (inputToken === 'mooney') {
      setBalance(ethMooneyBalance)
    } else if (inputToken === 'usdc') {
      setBalance(ethUsdcBalance)
    }
  }, [ethMooneyBalance, ethUsdcBalance, nativeBalance, inputToken])

  useEffect(() => {
    temporarilySkipNetworkCheck()
    setSelectedChain(ethereum)
  }, [setSelectedChain])

  useEffect(() => {
    if (inputToken !== 'usdc') return
    let cancelled = false
    fetchUsdcBridgeFee()
      .then((tier) => {
        if (cancelled) return
        setUsdcFeeTier(tier)
        setUsdcFeeError(false)
      })
      .catch(() => {
        if (cancelled) return
        setUsdcFeeError(true)
      })
    return () => {
      cancelled = true
    }
  }, [inputToken])

  const numAmount = parseFloat(String(amount)) || 0
  // For ETH, reserve L1 gas so a (near-)full-balance entry doesn't revert the
  // deposit on fees. MOONEY and USDC gas is paid separately in ETH, so they need no reserve.
  //
  // EIP-1559 wallets lock up maxFeePerGas * gasLimit upfront (not effectiveGasPrice),
  // so we must use maxFeePerGas here. The Arbitrum deposit also runs ~300k gas, not
  // 200k, so we use that larger estimate to avoid "insufficient funds" on MAX.
  const gasPriceForReserve =
    maxFeePerGas && maxFeePerGas > BigInt(0) ? maxFeePerGas : effectiveGasPrice
  const gasReserveEth =
    gasPriceForReserve > BigInt(0) ? Number(gasPriceForReserve * BigInt(300000)) / 1e18 : 0.004
  const spendableBalance =
    inputToken === 'eth' ? Math.max(0, Number(balance) - gasReserveEth) : Number(balance)
  const isOverBalance = balance !== undefined && numAmount > 0 && numAmount > spendableBalance
  const selectedToken = bridgeTokenById(inputToken)
  const tokenLabel = selectedToken.label
  const usdcPayUnits = inputToken === 'usdc' ? parseUsdcUnits(String(amount)) : null
  const usdcQuote =
    inputToken === 'usdc' && usdcFeeTier && usdcPayUnits !== null
      ? quoteUsdcForwardBurn(usdcPayUnits, usdcFeeTier)
      : null
  const usdcBlocked =
    inputToken === 'usdc' && numAmount > 0 && (usdcFeeError || !usdcFeeTier || !usdcQuote)
  const bridgeLabel =
    numAmount === 0
      ? 'Enter Amount'
      : isOverBalance
      ? `Not Enough ${tokenLabel}`
      : inputToken === 'usdc' && usdcFeeError
      ? 'Bridge fee unavailable'
      : inputToken === 'usdc' && !usdcFeeTier
      ? 'Loading bridge fee'
      : inputToken === 'usdc' && !usdcQuote
      ? 'Amount below bridge fee'
      : 'Bridge to Arbitrum'
  const receiveText =
    inputToken === 'usdc'
      ? usdcQuote
        ? formatUsdcUnits(usdcQuote.receiveAmount)
        : numAmount > 0
        ? '…'
        : '0.0'
      : !amount
      ? '0.0'
      : String(amount).endsWith('.')
      ? (parseFloat(amount) || 0).toLocaleString('en-US', { maximumFractionDigits: 18 }) + '.'
      : (parseFloat(amount) || 0).toLocaleString('en-US', {
          minimumFractionDigits: 0,
          maximumFractionDigits: 18,
        })

  return (
    <div className={styles.card}>
      <div className={styles.leg}>
        <div className={styles.legHead}>
          <div className={styles.token}>
            <div className={styles.icon}>
              <TokenSymbol />
            </div>
            <div>
              <p className={styles.label}>You pay</p>
              <p className={styles.symbol}>{tokenLabel}</p>
            </div>
          </div>
          <Listbox value={inputToken} onChange={setInputToken}>
            <div className={styles.picker}>
              <ListboxButton data-testid="bridge-token-select" className={styles.pickerButton}>
                <TokenSymbol />
                <span>{tokenLabel}</span>
                <ChevronUpDownIcon width={14} height={14} />
              </ListboxButton>
              <ListboxOptions className={styles.pickerMenu}>
                {BRIDGE_TOKENS.map((token) => (
                  <ListboxOption
                    key={token.id}
                    value={token.id}
                    data-testid={`bridge-token-option-${token.id}`}
                    className={styles.pickerOption}
                  >
                    <TokenSymbol token={token.id} />
                    <span>{token.label}</span>
                  </ListboxOption>
                ))}
              </ListboxOptions>
            </div>
          </Listbox>
        </div>
        <div className={styles.amountRow}>
          <div className={styles.amount}>
            <Input
              type="text"
              placeholder="0.0"
              bare
              value={amount}
              onChange={(e) => {
                let value = e.target.value
                value = value.replace(/[^0-9.]/g, '')
                const parts = value.split('.')
                if (parts.length > 2) {
                  value = parts[0] + '.' + parts.slice(1).join('')
                }
                if (inputToken === 'usdc' && value.includes('.')) {
                  const [whole, frac = ''] = value.split('.')
                  value = `${whole}.${frac.slice(0, 6)}`
                }
                if (parseFloat(value) < 0) value = '0'
                if (value.startsWith('0') && value.length > 1 && value[1] !== '.') {
                  value = value.substring(1)
                }
                setAmount(value)
              }}
              formatNumbers={true}
              maxWidth="max-w-none"
            />
          </div>
          {address && (
            <div className={styles.side}>
              <p className={styles.balance}>
                Balance: {Number(balance).toFixed(inputToken === 'usdc' ? 6 : 5)}
              </p>
              <button
                type="button"
                className={styles.max}
                onClick={() => {
                  if (inputToken === 'eth') {
                    const maxEth = Math.max(0, Number(balance) - gasReserveEth)
                    setAmount(maxEth > 0 ? String(parseFloat(maxEth.toFixed(7))) : '0')
                  } else {
                    setAmount(balance)
                  }
                }}
              >
                MAX
              </button>
            </div>
          )}
        </div>
      </div>

      <div className={styles.leg}>
        <div className={styles.legHead}>
          <div className={styles.token}>
            <div className={styles.icon}>
              <Image src="/icons/networks/arbitrum.svg" width={20} height={20} alt="Arbitrum" />
            </div>
            <div>
              <p className={styles.label}>You receive</p>
              <p className={styles.symbol}>{tokenLabel} on Arbitrum</p>
            </div>
          </div>
        </div>
        <div className={styles.amountRow}>
          <p className={styles.amount} data-testid="bridge-receive-amount">
            {receiveText}
          </p>
        </div>
      </div>

      <div className={styles.notice}>
        <p>Bridging can take up to 15 minutes after the transaction has been confirmed.</p>
        {inputToken === 'usdc' && (
          <p data-testid="bridge-usdc-fee-note">
            {usdcQuote
              ? `Up to ${formatUsdcUnits(
                  usdcQuote.maxFee
                )} USDC covers the Circle fee. You receive native USDC on Arbitrum, which marketplace listings use.`
              : 'USDC bridges to native USDC on Arbitrum, the token marketplace listings use. A small Circle fee is deducted from the amount.'}
          </p>
        )}
      </div>

      {!address || isEOA ? (
        <PrivyWeb3Button
          v5
          noGradient
          noPadding
          signInLabel="Sign In to Bridge to Arbitrum"
          skipNetworkCheck={skipNetworkCheck}
          requiredChain={ethereum}
          className={styles.action}
          label={bridgeLabel}
          isDisabled={!isEOA || numAmount === 0 || isOverBalance || usdcBlocked}
          action={async () => {
            try {
              if (inputToken === 'eth') {
                await depositEth()
              } else if (inputToken === 'mooney') {
                await depositMooney()
              } else {
                await depositUsdc()
              }
            } catch (err: any) {
              console.log(err.message)
              if (
                err.message.includes('insufficient funds') ||
                err.message.includes('No retryable data found in error')
              ) {
                toast.error('Insufficient balance.')
              } else if (inputToken === 'usdc') {
                toast.error('Could not bridge USDC.')
              }
            }
          }}
        />
      ) : (
        <div className={styles.blocked}>Multi-sig not supported</div>
      )}
    </div>
  )
}
