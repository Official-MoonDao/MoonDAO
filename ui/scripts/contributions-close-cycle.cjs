'use strict'

const { ethers } = require('ethers')

const ADMIN_SAFE = '0x29B0D7d7f0C88Ce0DF1De5888b37B90A6faF75cB'
const CONTRIBUTIONS = '0xdf72dB1BB0a1aDdc6A97628513726090C6223669'
const CHAIN_ID = '42161'
const CLOSE_CALLDATA_20271 =
  '0x3f6fff4e0000000000000000000000000000000000000000000000000000000000004f2f'

function quarterParts(cycleId) {
  if (typeof cycleId !== 'number' || !Number.isInteger(cycleId)) {
    throw new Error('cycle id must be an integer')
  }
  const year = Math.floor(cycleId / 10)
  const quarter = cycleId % 10
  if (quarter < 1 || quarter > 4) {
    throw new Error('cycle id is not a quarter code')
  }
  return { year, quarter }
}

function nextQuarterId(current) {
  const { year, quarter } = quarterParts(current)
  if (quarter === 4) return (year + 1) * 10 + 1
  return year * 10 + (quarter + 1)
}

function assertNextGreater(current, next) {
  if (typeof current !== 'number' || typeof next !== 'number' || !(next > current)) {
    throw new Error('next must be greater than currentCycleId')
  }
}

function resolveNext(current, override) {
  if (override === undefined || override === null || override === '') {
    return nextQuarterId(current)
  }
  if (typeof override !== 'number' || !Number.isInteger(override)) {
    throw new Error('next must be an integer')
  }
  assertNextGreater(current, override)
  return override
}

function quarterEnd(cycleId) {
  const { year, quarter } = quarterParts(cycleId)
  const monthDay = {
    1: '03-31',
    2: '06-30',
    3: '09-30',
    4: '12-31',
  }[quarter]
  return `${year}-${monthDay}`
}

function sameAddress(actual, expected) {
  if (typeof actual !== 'string' || typeof expected !== 'string') return false
  return actual.toLowerCase() === expected.toLowerCase()
}

function assertOwner(actual, expected) {
  if (!sameAddress(actual, expected)) {
    throw new Error('owner is not the Admin Safe')
  }
}

function identicalPending(rows, to, calldata) {
  if (!Array.isArray(rows) || typeof to !== 'string' || typeof calldata !== 'string') return false
  if (!to || !calldata) return false
  const toKey = to.toLowerCase()
  const dataKey = calldata.toLowerCase()
  return rows.some((row) => {
    if (!row || typeof row.to !== 'string' || typeof row.data !== 'string' || !row.data) return false
    return row.to.toLowerCase() === toKey && row.data.toLowerCase() === dataKey
  })
}

function inList(address, list) {
  if (typeof address !== 'string') return false
  const key = address.toLowerCase()
  return (list || []).some((item) => typeof item === 'string' && item.toLowerCase() === key)
}

function assertProposer(address, owners, delegates) {
  if (inList(address, owners)) {
    throw new Error('proposer is an owner')
  }
  if (!inList(address, delegates)) {
    throw new Error('proposer is not a delegate')
  }
}

function encodeCloseCycle(next) {
  if (typeof next !== 'number' || !Number.isInteger(next) || next < 0) {
    throw new Error('next cycle id must be a non-negative integer')
  }
  const iface = new ethers.utils.Interface(['function closeCycle(uint256 nextCycleId)'])
  return iface.encodeFunctionData('closeCycle', [next])
}

function transactionBuilder({ safe, to, next, data }) {
  return {
    version: '1.0',
    chainId: CHAIN_ID,
    createdAt: 0,
    meta: {
      name: 'Close Contributions cycle',
      description:
        'Propose closeCycle so the next quarter opens. Signers send it on or after the quarter boundary.',
      txBuilderVersion: '1.16.5',
      createdFromSafeAddress: safe,
      createdFromOwnerAddress: '',
    },
    transactions: [
      {
        to,
        value: '0',
        data,
        contractMethod: {
          inputs: [
            {
              internalType: 'uint256',
              name: 'nextCycleId',
              type: 'uint256',
            },
          ],
          name: 'closeCycle',
          payable: false,
        },
        contractInputsValues: {
          nextCycleId: String(next),
        },
      },
    ],
  }
}

module.exports = {
  ADMIN_SAFE,
  CONTRIBUTIONS,
  CHAIN_ID,
  CLOSE_CALLDATA_20271,
  nextQuarterId,
  resolveNext,
  quarterEnd,
  assertOwner,
  assertNextGreater,
  identicalPending,
  assertProposer,
  encodeCloseCycle,
  transactionBuilder,
}
