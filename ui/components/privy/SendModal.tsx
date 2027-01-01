import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { COIN_ICONS } from 'const/icons'
import { ethers } from 'ethers'
import Image from 'next/image'
import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { getContract, prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import {
  arbitrum,
  arbitrumSepolia,
  base,
  ethereum,
  optimismSepolia,
  polygon,
  sepolia,
} from '@/lib/rpc/chains'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import { useWalletTokens } from '@/lib/tokens/hooks/useWalletTokens'
import { maxSendAmount, sendReserveWei } from '@/lib/tokens/maxSend'
import { selectedNativeToken } from '@/lib/tokens/nativeTokenSymbols'
import Modal from '../layout/Modal'

const formatReserve = (amount: number) =>
  amount.toLocaleString(undefined, { maximumSignificantDigits: 2 })

export default function SendModal({
  account,
  selectedChain,
  networkIcon,
  setEnabled,
  nativeBalance,
  tokens,
}: any) {
  const chainSlug = getChainSlug(selectedChain)
  const [to, setTo] = useState<string>('')
  const [amount, setAmount] = useState<string>('')
  const [selectedToken, setSelectedToken] = useState<string>('native')
  const [isLoading, setIsLoading] = useState(false)

  // Local network state for SendModal
  const [sendModalChain, setSendModalChain] = useState(selectedChain)
  const [networkDropdown, setNetworkDropdown] = useState(false)

  const sendModalChainSlug = getChainSlug(sendModalChain)

  // Available chains for the network selector
  const availableChains = [
    arbitrum,
    ethereum,
    base,
    polygon,
    sepolia,
    arbitrumSepolia,
    optimismSepolia,
  ]

  // Fetch tokens for the selected network in SendModal
  const {
    tokens: modalTokens,
    loading: modalTokensLoading,
    error: modalTokensError,
  } = useWalletTokens(account?.address, sendModalChainSlug)

  // Get native balance for selected network
  const modalNativeBalance = sendModalChain.id === selectedChain.id ? nativeBalance : 0
  const { maxFeePerGas, isLoading: gasPriceLoading } = useGasPrice(sendModalChain)

  // Create a combined list of native + ERC-20 tokens
  const allTokens = useMemo(() => {
    const nativeToken = {
      TokenAddress: 'native',
      TokenSymbol: selectedNativeToken[sendModalChainSlug],
      TokenName: 'Native Token',
      // In wei like the tokens below, or a balance of exactly 2 ETH reads as 2 wei.
      TokenBalance: ethers.utils.parseEther(Number(modalNativeBalance || 0).toFixed(7)).toString(),
      TokenDivisor: '18',
    }

    // Convert walletTokens format to SendModal format
    const formattedTokens = Array.isArray(modalTokens)
      ? modalTokens.map((token) => ({
          TokenAddress: token.contractAddress,
          TokenSymbol: token.symbol,
          TokenName: token.name,
          TokenBalance: token.balance, // This is already the raw balance from API
          TokenDivisor: token.decimals.toString(),
        }))
      : []

    return [nativeToken, ...formattedTokens]
  }, [modalTokens, modalNativeBalance, sendModalChainSlug])

  // Reset selected token when network changes
  useEffect(() => {
    setSelectedToken('native')
    setAmount('')
  }, [sendModalChain.id])

  // Close network dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Element
      if (!target.closest('.network-dropdown-container')) {
        setNetworkDropdown(false)
      }
    }

    if (networkDropdown) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [networkDropdown])

  // Get the currently selected token data
  const selectedTokenData = useMemo(() => {
    return allTokens.find(
      (token) =>
        token.TokenAddress === selectedToken ||
        (selectedToken === 'native' && token.TokenAddress === 'native')
    )
  }, [selectedToken, allTokens])

  // Calculate formatted balance for display
  // Get the formatted balance for display
  const formattedBalance = useMemo(() => {
    if (!selectedTokenData) return 0
    const balance = selectedTokenData.TokenBalance
    const decimals = parseInt(selectedTokenData.TokenDivisor)

    try {
      return Number(ethers.utils.formatUnits(balance, decimals))
    } catch (error) {
      console.error('Error formatting balance:', error, balance)
      return 0
    }
  }, [selectedTokenData])

  const isNative = selectedToken === 'native'
  // While it loads, `maxFeePerGas` can still be the last network's.
  const reserveWei = isNative
    ? sendReserveWei(sendModalChain.id, gasPriceLoading ? undefined : maxFeePerGas)
    : 0n
  const reserveEth = Number(reserveWei) / 1e18
  const nativeSymbol = selectedNativeToken[sendModalChainSlug] || 'ETH'

  // What the Max button fills in
  const maxAmount = useMemo(() => {
    if (!selectedTokenData) return '0'
    try {
      return maxSendAmount(
        BigInt(selectedTokenData.TokenBalance),
        parseInt(selectedTokenData.TokenDivisor),
        reserveWei
      )
    } catch (error) {
      console.error('Error working out the most that can be sent:', error)
      return '0'
    }
  }, [selectedTokenData, reserveWei])

  const getTokenIcon = useCallback(
    (symbol: string) => {
      if (symbol in COIN_ICONS) {
        return (
          <Image
            src={COIN_ICONS[symbol as keyof typeof COIN_ICONS]}
            width={24}
            height={24}
            alt={symbol}
            className={symbol === 'MOONEY' ? 'rounded-full' : ''}
          />
        )
      }
      return (
        <div className="relative flex mt-2 sm:mt-0 gap-2 items-center sm:bg-[#111C42] rounded-full p-1 sm:px-2">
          <Image
            src="/assets/icon-star.svg"
            alt="Token"
            width={20}
            height={20}
            className="bg-orange-500 rounded-full p-1 w-5 h-5"
          />
        </div>
      )
    },
    [sendModalChainSlug, networkIcon]
  )

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)

    try {
      if (!to || !amount) {
        return toast.error('Please fill in all fields.')
      } else if (to.length !== 42 || !to.startsWith('0x')) {
        return toast.error('Invalid address.')
      } else if (Number(amount) <= 0) {
        return toast.error('Invalid amount.')
      }

      if (!selectedTokenData) {
        return toast.error('Invalid token selected.')
      }

      const numAmount = Number(amount)
      if (numAmount > formattedBalance) {
        return toast.error('Insufficient funds.')
      }

      const decimals = parseInt(selectedTokenData.TokenDivisor)
      const formattedAmount = ethers.utils.parseUnits(amount.toString(), decimals)

      let receipt
      if (selectedToken === 'native') {
        // Send native token (ETH, MATIC, etc.)
        receipt = await account?.sendTransaction({
          to,
          value: BigInt(formattedAmount.toString()),
        })
      } else {
        // Send ERC-20 token using generic contract interface
        const contract = getContract({
          client,
          address: selectedTokenData.TokenAddress,
          chain: sendModalChain,
          abi: [
            {
              name: 'transfer',
              type: 'function',
              stateMutability: 'nonpayable',
              inputs: [
                { name: 'to', type: 'address' },
                { name: 'amount', type: 'uint256' },
              ],
              outputs: [{ name: '', type: 'bool' }],
            },
          ],
        })

        const transaction = prepareContractCall({
          contract,
          method: 'transfer',
          params: [to, BigInt(formattedAmount.toString())],
        })

        receipt = await sendAndConfirmTransaction({
          transaction,
          account,
        })
      }

      if (receipt) {
        toast.success('Transaction sent successfully!')
        setTo('')
        setAmount('')
        setEnabled(false)
      }
    } catch (err: any) {
      console.error('Transaction error:', err)
      toast.error(err?.message || 'Transaction failed. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Modal id="send-modal-backdrop" setEnabled={setEnabled} title="Send Funds" size="lg">
      <div className="flex flex-col gap-6">
        <p className="text-gray-300 text-sm -mt-4">{sendModalChain.name}</p>
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Network Selection */}
          <div className="space-y-3 network-dropdown-container">
            <label className="text-gray-300 font-medium text-sm uppercase tracking-wide">
              Network
            </label>
            <div className="relative">
              <div
                className="w-full bg-black/20 border border-white/10 rounded-lg p-4 text-white cursor-pointer hover:bg-black/30 hover:border-white/20 transition-all duration-200 flex items-center justify-between"
                onClick={() => setNetworkDropdown(!networkDropdown)}
              >
                <div className="flex items-center space-x-3">
                  <Image
                    src={`/icons/networks/${sendModalChainSlug}.svg`}
                    width={20}
                    height={20}
                    alt={sendModalChain.name || 'Network'}
                    className="object-contain"
                  />
                  <span className="font-medium">{sendModalChain.name || 'Unknown Network'}</span>
                </div>
                <ChevronDownIcon
                  className={`w-5 h-5 text-gray-400 transition-transform duration-200 ${
                    networkDropdown ? 'rotate-180' : ''
                  }`}
                />
              </div>

              {networkDropdown && (
                <div className="absolute top-full mt-2 w-full bg-gradient-to-br from-gray-900 via-blue-900/30 to-purple-900/20 backdrop-blur-xl border border-white/10 rounded-lg shadow-2xl z-[10000] max-h-48 overflow-y-auto">
                  {availableChains.map((chain) => (
                    <button
                      key={chain.id}
                      type="button"
                      className="w-full flex items-center space-x-3 p-3 hover:bg-white/10 transition-colors duration-200 text-left first:rounded-t-lg last:rounded-b-lg"
                      onClick={() => {
                        setSendModalChain(chain)
                        setNetworkDropdown(false)
                      }}
                    >
                      <Image
                        src={`/icons/networks/${getChainSlug(chain)}.svg`}
                        width={20}
                        height={20}
                        alt={chain.name || 'Chain'}
                        className="object-contain"
                      />
                      <span className="font-medium text-white">
                        {chain.name || 'Unknown Network'}
                        <span className="text-gray-400 text-xs font-medium uppercase tracking-wide">
                          {chain === arbitrum ? '(Recommended)' : ''}
                        </span>
                      </span>
                      {chain.id === sendModalChain.id && (
                        <div className="ml-auto w-2 h-2 bg-blue-500 rounded-full"></div>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Token Selection */}
          <div className="space-y-3">
            <label className="text-gray-300 font-medium text-sm uppercase tracking-wide">
              Select Token
            </label>
            <div className="relative">
              <select
                className="w-full bg-black/20 border border-white/10 rounded-lg p-4 text-white appearance-none cursor-pointer hover:bg-black/30 hover:border-white/20 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50"
                value={selectedToken}
                onChange={({ target }) => setSelectedToken(target.value)}
              >
                {allTokens.map((token) => (
                  <option key={token.TokenAddress} value={token.TokenAddress}>
                    {token.TokenSymbol}
                    {token.TokenAddress !== 'native' &&
                      ` (${token.TokenAddress.slice(0, 6)}...${token.TokenAddress.slice(-4)})`}
                  </option>
                ))}
              </select>
              <ChevronDownIcon className="absolute right-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
            </div>

            {/* Loading state for tokens */}
            {modalTokensLoading && (
              <div className="bg-black/10 rounded-lg p-3 border border-white/5">
                <div className="flex items-center justify-center space-x-2 text-gray-400">
                  <div className="w-4 h-4 border-2 border-gray-400/30 border-t-gray-400 rounded-full animate-spin"></div>
                  <span className="text-sm">
                    Loading tokens for {sendModalChain.name || 'selected network'}...
                  </span>
                </div>
              </div>
            )}

            {/* Error state for tokens */}
            {modalTokensError && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3">
                <p className="text-red-400 text-sm">{modalTokensError}</p>
              </div>
            )}

            {/* Selected Token Display */}
            {selectedTokenData && (
              <div className="bg-black/20 rounded-lg p-4 border border-white/5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="w-8 h-8 rounded-full overflow-hidden bg-white/5 p-1 flex items-center justify-center">
                      {getTokenIcon(selectedTokenData.TokenSymbol)}
                    </div>
                    <div>
                      <p className="font-medium text-white">{selectedTokenData.TokenSymbol}</p>
                      <p className="text-gray-400 text-xs">
                        {selectedTokenData.TokenName}
                        {selectedTokenData.TokenAddress !== 'native' && (
                          <span className="block font-mono text-xs">
                            {selectedTokenData.TokenAddress.slice(0, 6)}...
                            {selectedTokenData.TokenAddress.slice(-4)}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-white">
                      {formattedBalance.toLocaleString(undefined, {
                        maximumFractionDigits: 6,
                      })}
                    </p>
                    <p className="text-gray-400 text-xs">Available</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Recipient Address */}
          <div className="space-y-3">
            <label className="text-gray-300 font-medium text-sm uppercase tracking-wide">
              Recipient Address
            </label>
            <input
              type="text"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="0x..."
              className="w-full bg-black/20 border border-white/10 rounded-lg p-4 text-white placeholder-gray-400 hover:bg-black/30 hover:border-white/20 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50"
            />
          </div>

          {/* Amount */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-gray-300 font-medium text-sm uppercase tracking-wide">
                Amount
              </label>
              <button
                type="button"
                className="text-blue-400 hover:text-blue-300 text-sm font-medium transition-colors disabled:text-gray-500"
                disabled={maxAmount === '0'}
                onClick={() => setAmount(maxAmount)}
              >
                Max:{' '}
                {Number(maxAmount).toLocaleString(undefined, {
                  maximumFractionDigits: 6,
                })}
              </button>
            </div>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.0"
              step="any"
              min="0"
              className="w-full bg-black/20 border border-white/10 rounded-lg p-4 text-white placeholder-gray-400 hover:bg-black/30 hover:border-white/20 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50"
            />
            {isNative && formattedBalance > 0 && (
              <p className="text-gray-400 text-xs">
                {maxAmount === '0'
                  ? `Your balance may only cover the network fee. Keep about ${formatReserve(
                      reserveEth
                    )} ${nativeSymbol} for it.`
                  : `Max leaves about ${formatReserve(
                      reserveEth
                    )} ${nativeSymbol} for the network fee.`}
              </p>
            )}
          </div>

          {/* Send Button */}
          <button
            type="submit"
            disabled={isLoading || !to || !amount || Number(amount) <= 0}
            className="w-full bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 disabled:from-gray-600 disabled:to-gray-700 disabled:cursor-not-allowed text-white py-4 px-6 rounded-lg font-semibold transition-all duration-200 transform hover:scale-105 disabled:hover:scale-100 shadow-lg disabled:opacity-50"
          >
            {isLoading ? (
              <div className="flex items-center justify-center space-x-2">
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                <span>Sending...</span>
              </div>
            ) : (
              'Send Transaction'
            )}
          </button>
        </form>
      </div>
    </Modal>
  )
}
