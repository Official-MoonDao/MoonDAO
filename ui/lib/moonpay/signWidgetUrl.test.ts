/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import crypto from 'crypto'
import { buildSignedMoonPayUrl, canonicalizeIp, canServeMoonPayWidget } from './signWidgetUrl'

const hmac = (key: string, msg: string) =>
  crypto.createHmac('sha256', key).update(msg).digest('base64')

describe('canonicalizeIp', () => {
  it('keeps plain IPv4 and strips leading zeros and ports', () => {
    assert.strictEqual(canonicalizeIp('203.0.113.42'), '203.0.113.42')
    assert.strictEqual(canonicalizeIp('203.000.113.042'), '203.0.113.42')
    assert.strictEqual(canonicalizeIp('203.0.113.42:443'), '203.0.113.42')
  })

  it('unmaps IPv4-mapped IPv6', () => {
    assert.strictEqual(canonicalizeIp('::ffff:203.0.113.42'), '203.0.113.42')
  })

  it('compresses IPv6 to RFC 5952 form and strips brackets and ports', () => {
    assert.strictEqual(canonicalizeIp('2001:0DB8:0000:0000:0000:0000:0000:0001'), '2001:db8::1')
    assert.strictEqual(canonicalizeIp('[2001:db8::1]:443'), '2001:db8::1')
  })

  it('rejects garbage', () => {
    assert.strictEqual(canonicalizeIp(''), null)
    assert.strictEqual(canonicalizeIp('999.1.1.1'), null)
    assert.strictEqual(canonicalizeIp('not-an-ip'), null)
  })
})

describe('canServeMoonPayWidget', () => {
  it('refuses sandbox keys in production only', () => {
    assert.strictEqual(canServeMoonPayWidget('sk_test_secret', 'production'), false)
    assert.strictEqual(canServeMoonPayWidget('sk_live_secret', 'production'), true)
    assert.strictEqual(canServeMoonPayWidget('sk_test_secret', 'preview'), true)
    assert.strictEqual(canServeMoonPayWidget('sk_test_secret', undefined), true)
  })
})

describe('buildSignedMoonPayUrl', () => {
  const base = {
    publishableKey: 'pk_test_abc',
    secretKey: 'sk_test_secret',
    customerIp: '203.0.113.42',
    params: {
      currencyCode: 'eth_arbitrum',
      walletAddress: '0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae',
      quoteCurrencyAmount: '0.036000',
      email: 'a+b@example.com',
      skipped: undefined,
    },
  }

  it('uses the sandbox host for test keys and production for live keys', () => {
    assert.ok(buildSignedMoonPayUrl(base).startsWith('https://buy-sandbox.moonpay.com/?'))
    const live = buildSignedMoonPayUrl({ ...base, secretKey: 'sk_live_secret' })
    assert.ok(live.startsWith('https://buy.moonpay.com/?'))
  })

  it('binds the IP inside the signed query and appends signature last', () => {
    const url = buildSignedMoonPayUrl(base)
    const [unsigned, signaturePart] = url.split('&signature=')
    const parsed = new URL(unsigned)

    assert.strictEqual(parsed.searchParams.get('apiKey'), 'pk_test_abc')
    assert.strictEqual(parsed.searchParams.get('email'), 'a+b@example.com')
    assert.strictEqual(parsed.searchParams.has('skipped'), false)
    assert.strictEqual(
      parsed.searchParams.get('allowedIpAddress'),
      hmac('sk_test_secret', '203.0.113.42')
    )
    assert.strictEqual(decodeURIComponent(signaturePart), hmac('sk_test_secret', parsed.search))
  })

  it('omits allowedIpAddress when the IP is unknown', () => {
    const url = buildSignedMoonPayUrl({ ...base, customerIp: null })
    assert.strictEqual(new URL(url).searchParams.has('allowedIpAddress'), false)
  })
})
