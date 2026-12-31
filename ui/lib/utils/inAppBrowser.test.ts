/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import {
  detectInAppBrowser,
  externalBrowserUrl,
  loginMethodsFor,
  mobileOsFromUserAgent,
  openExternallySteps,
} from './inAppBrowser'

const UA = {
  instagramIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,3; iOS 18_1; en_US; en; scale=3.00; 1290x2796; 653035429)',
  instagramAndroid:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.81 Mobile Safari/537.36 Instagram 352.0.0.38.100 Android (34/14; 420dpi; 1080x2205; Google/google; Pixel 8; shiba; shiba; en_US; 646343418)',
  facebookIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.40.107;FBBV/609402540;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.5;FBSS/3;FBCR/;FBID/phone;FBLC/en_US;FBOP/80]',
  facebookAndroid:
    'Mozilla/5.0 (Linux; Android 13; SM-S911B Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/128.0.6613.127 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/479.0.0.48.79;]',
  threadsIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Barcelona 353.0.0.31.89 (iPhone16,1; iOS 18_0; en_US; en; scale=3.00; 1179x2556; 651434512)',
  tiktok:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_34.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/en Region/US',
  xIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/10.63',
  xAndroid:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0.6668.81 Mobile Safari/537.36 TwitterAndroid',
  safariIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  chromeDesktop:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}

describe('inAppBrowser', () => {
  it('detects social app browsers and their OS', () => {
    assert.deepStrictEqual(detectInAppBrowser(UA.instagramIos), { app: 'instagram', os: 'ios' })
    assert.deepStrictEqual(detectInAppBrowser(UA.instagramAndroid), {
      app: 'instagram',
      os: 'android',
    })
    assert.deepStrictEqual(detectInAppBrowser(UA.facebookIos), { app: 'facebook', os: 'ios' })
    assert.deepStrictEqual(detectInAppBrowser(UA.facebookAndroid), {
      app: 'facebook',
      os: 'android',
    })
    assert.deepStrictEqual(detectInAppBrowser(UA.threadsIos), { app: 'threads', os: 'ios' })
    assert.deepStrictEqual(detectInAppBrowser(UA.tiktok), { app: 'tiktok', os: 'ios' })
    assert.deepStrictEqual(detectInAppBrowser(UA.xIos), { app: 'x', os: 'ios' })
    assert.deepStrictEqual(detectInAppBrowser(UA.xAndroid), { app: 'x', os: 'android' })
  })

  it('leaves regular browsers alone', () => {
    assert.strictEqual(detectInAppBrowser(UA.safariIos), null)
    assert.strictEqual(detectInAppBrowser(UA.chromeAndroid), null)
    assert.strictEqual(detectInAppBrowser(UA.chromeDesktop), null)
    assert.strictEqual(detectInAppBrowser(''), null)
    assert.strictEqual(detectInAppBrowser(undefined), null)
  })

  it('reads the OS from the user agent', () => {
    assert.strictEqual(mobileOsFromUserAgent(UA.safariIos), 'ios')
    assert.strictEqual(mobileOsFromUserAgent(UA.chromeAndroid), 'android')
    assert.strictEqual(mobileOsFromUserAgent(UA.chromeDesktop), 'other')
  })

  it('builds a Chrome intent link on Android that keeps the query and drops the hash', () => {
    const url = 'https://moondao.com/citizen?utm_source=instagram&utm_campaign=q4#top'
    assert.strictEqual(
      externalBrowserUrl(url, 'android'),
      'intent://moondao.com/citizen?utm_source=instagram&utm_campaign=q4#Intent;scheme=https;' +
        'package=com.android.chrome;S.browser_fallback_url=' +
        encodeURIComponent('https://moondao.com/citizen?utm_source=instagram&utm_campaign=q4') +
        ';end'
    )
  })

  it('builds a Safari link on iOS', () => {
    assert.strictEqual(
      externalBrowserUrl('https://moondao.com/citizen?utm_source=instagram', 'ios'),
      'x-safari-https://moondao.com/citizen?utm_source=instagram'
    )
  })

  it('returns no link for other platforms, http, or bad input', () => {
    assert.strictEqual(externalBrowserUrl('https://moondao.com/citizen', 'other'), null)
    assert.strictEqual(externalBrowserUrl('http://localhost:3000/citizen', 'ios'), null)
    assert.strictEqual(externalBrowserUrl('not a url', 'android'), null)
  })

  it('names the right browser in the manual steps', () => {
    assert.match(openExternallySteps({ app: 'instagram', os: 'ios' }), /Safari/)
    assert.match(openExternallySteps({ app: 'instagram', os: 'android' }), /Chrome/)
    assert.match(openExternallySteps({ app: 'tiktok', os: 'ios' }), /Open in browser/)
  })

  it('offers Google sign-in except inside another app', () => {
    assert.ok(loginMethodsFor(UA.safariIos).includes('google'))
    assert.ok(loginMethodsFor(undefined).includes('google'))
    const inApp = loginMethodsFor(UA.instagramIos)
    assert.ok(!inApp.includes('google'))
    assert.ok(inApp.includes('email') && inApp.includes('wallet'))
  })
})
