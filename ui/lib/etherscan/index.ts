export async function getETHPrice(): Promise<number> {
  // Try Etherscan first if API key is available
  if (process.env.NEXT_PUBLIC_ETHERSCAN_API_KEY) {
    try {
      const response = await fetch(
        `https://api.etherscan.io/v2/api?module=stats&action=ethprice&chainId=1&apikey=${process.env.NEXT_PUBLIC_ETHERSCAN_API_KEY}`
      )
      const data = await response.json()
      if (data.message === 'OK' && data.result?.ethusd) {
        const price = parseFloat(data.result.ethusd)
        if (!isNaN(price) && price > 0) {
          return price
        }
      }
    } catch (error) {
      console.warn('Etherscan API failed, trying Coinbase fallback:', error)
    }
  }

  // Fallback to Coinbase API directly (no API key required)
  try {
    const response = await fetch(
      'https://api.coinbase.com/v2/prices/ETH-USD/spot',
      {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      }
    )

    if (!response.ok) {
      throw new Error(`Coinbase API error: ${response.status}`)
    }

    const data = await response.json()
    const price = parseFloat(data.data?.amount)

    if (!isNaN(price) && price > 0) {
      return price
    }

    throw new Error('Invalid price from Coinbase API')
  } catch (error) {
    console.error('Failed to fetch ETH price from all sources:', error)
    throw new Error('Unable to fetch ETH price')
  }
}
