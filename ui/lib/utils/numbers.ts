import { BigNumber, BigNumberish, ethers } from 'ethers'
import { formatUnits } from 'ethers/lib/utils'

export function stringToNumber(string: any, decimals: any) {
  return Number(string).toFixed(decimals)
}

export function truncateTokenValue(value: number | string, token: string) {
  const normalized = typeof value === 'string' ? value.replace(/,/g, '') : value
  let truncatedValue
  const decimalPlaces = normalized.toString().split('.')[1]?.length || 0
  if (token === 'ETH') {
    truncatedValue = Number(normalized).toFixed(Math.min(decimalPlaces, 5))
  } else if (
    token === 'USDC' ||
    token === 'USDT' ||
    token === 'DAI' ||
    token === 'MOONEY'
  ) {
    truncatedValue = Number(normalized).toFixed(Math.min(decimalPlaces, 2))
  } else {
    truncatedValue = Number(normalized)
  }
  const numericValue = parseFloat(String(truncatedValue))
  return formatNumberWithCommas(numericValue.toString())
}

export enum NumberType {
  number = 'number',
  bignumber = 'bignumber',
  string = 'string',
}

// Utility function to format numbers with commas
export function formatNumberWithCommas(numStr: string): string {
  const [integerPart, decimalPart] = numStr.split('.')
  const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return decimalPart ? `${formattedInteger}.${decimalPart}` : formattedInteger
}

// Utility function to format numbers with commas and exactly 2 decimals
export function formatNumberWithCommasAndDecimals(num: number | string, decimals: number = 2): string {
  const numValue = typeof num === 'string' ? parseFloat(num) : num
  if (isNaN(numValue)) return '0.00'
  
  return numValue.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

export function transformNumber(
  num: number | BigNumber | string,
  to: NumberType,
  decimals = 18
): BigNumber | string | number {
  if (!num) {
    return to === NumberType.bignumber ? ethers.BigNumber.from('0') : 0
  }

  if (to === NumberType.bignumber) {
    if (num instanceof ethers.BigNumber) return num

    return ethers.utils.parseUnits(
      typeof num === 'string' ? num : num.toString(),
      decimals
    )
  } else if (to === NumberType.number) {
    if (typeof num === 'number') return num

    if (num instanceof ethers.BigNumber) {
      return stringToNumber(ethers.utils.formatUnits(num, 18), decimals)
    } else if (typeof num === 'string') {
      return parseFloat(num).toFixed(decimals)
    }
  } else if (to === NumberType.string) {
    if (typeof num === 'string') return formatNumberWithCommas(num)

    if (num instanceof ethers.BigNumber) {
      const formattedNum = stringToNumber(
        ethers.utils.formatUnits(num, 18),
        decimals
      ).toString()
      return formatNumberWithCommas(formattedNum)
    } else if (typeof num === 'number') {
      const formattedNum = num.toFixed(decimals).toString()
      return formatNumberWithCommas(formattedNum)
    }
  }
  return 0
}

export const fromWad = (wadValue?: BigNumberish) => {
  const result = formatUnits(wadValue ?? '0')
  return result.substring(result.length - 2) === '.0'
    ? result.substring(0, result.length - 2)
    : result
}

export const wadToFloat = (wadValue?: BigNumberish) => {
  return parseFloat(fromWad(wadValue))
}

/**
 * Formats contribution amounts with appropriate precision
 * @param output - The number to format
 * @returns Formatted string or 0 if invalid
 */
export function formatContributionOutput(output: number): string | number {
  if (!Number.isFinite(output) || output <= 0) return 0

  if (output >= 1) {
    return Math.floor(output).toLocaleString()
  }
  if (output < 0.01) {
    return (Math.floor(output * 1000) / 1000).toFixed(3).toString()
  }
  if (output < 0.1) {
    return (Math.floor(output * 100) / 100).toFixed(2).toString()
  }

  return (Math.floor(output * 10) / 10).toFixed(1).toString()
}

/** The nearest real page, for links that point before the first or past the last one. */
export function clampPage(page: number, maxPage: number): number {
  if (!Number.isFinite(page)) return 1
  return Math.min(Math.max(1, Math.trunc(page)), Math.max(1, maxPage))
}
