// Load this through `loadWalletAdapter`. Importing it directly puts ethers back in the
// script every page downloads.
export { ethers5Adapter } from 'thirdweb/adapters/ethers5'
export { getWalletEthersProvider } from './getWalletEthersProvider'
