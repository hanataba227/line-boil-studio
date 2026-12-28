import { afterEach, describe, expect, it, vi } from 'vitest'
import { inAppBrowser } from '../in-app'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; SM-S928N) AppleWebKit/537.36 (KHTML, like Gecko)'

describe('앱 안의 브라우저', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([
    ['카카오톡 안드로이드', `${ANDROID} Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36;KAKAOTALK 2511000`],
    ['카카오톡 아이폰', `${IPHONE} Mobile/15E148 KAKAOTALK 11.0.0`],
    ['인스타그램', `${IPHONE} Mobile/22F76 Instagram 380.0.0.28.85 (iPhone16,2; iOS 18_5; ko_KR)`],
    ['페이스북', `${IPHONE} Mobile/22F76 [FBAN/FBIOS;FBAV/500.0.0.50.80;FBBV/700]`],
    ['페이스북 안드로이드', `${ANDROID} Chrome/130.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/500.0;]`],
    ['라인', `${IPHONE} Mobile/15E148 Safari Line/15.0.0`],
    ['네이버', `${ANDROID} Chrome/130.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.0.0)`],
    ['X 아이폰', `${IPHONE} Mobile/22F76 Twitter for iPhone/11.0`],
    ['틱톡', `${IPHONE} Mobile/22F76 musical_ly_39.0.0 JsSdk/2.0`],
    ['틱톡 (다른 표기)', `${IPHONE} Mobile/15E148 Safari/604.1 trill_43.0.0 BytedanceWebview/d8a21c6`],
    ['다음', `${IPHONE} Safari/605.1.15 Mobile/15E148 DaumApps/7.5.1 DaumDevice/mobile`],
    ['아이패드 웹뷰', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)'],
    ['스냅챗', `${IPHONE} Mobile/22F76 Snapchat/13.0 (like Safari/8620.2.4, panda)`],
    ['안드로이드 웹뷰', 'Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36 Version/4.0 Chrome/130.0 Mobile Safari/537.36'],
    ['아이폰 웹뷰', `${IPHONE} Mobile/15E148`],
  ])('%s', (_name, ua) => expect(inAppBrowser(ua)).toBe(true))

  it.each([
    ['아이폰 Safari', `${IPHONE} Version/18.5 Mobile/15E148 Safari/604.1`],
    ['아이폰 Chrome', `${IPHONE} CriOS/130.0 Mobile/15E148 Safari/604.1`],
    ['아이폰 Firefox', `${IPHONE} FxiOS/130.0 Mobile/15E148 Safari/605.1.15`],
    ['안드로이드 Chrome', `${ANDROID} Chrome/130.0.0.0 Mobile Safari/537.36`],
    ['삼성 인터넷', `${ANDROID} SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36`],
    ['웨일', `${ANDROID} Chrome/130.0 Whale/1.0.0.0 Crosswalk/30 Mobile Safari/537.36`],
    ['PC', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'],
    ['맥 Firefox', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0'],
    ['맥 Safari', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15'],
  ])('%s은 아니다', (_name, ua) => expect(inAppBrowser(ua)).toBe(false))

  it('홈 화면에 설치한 앱은 아니다', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('standalone') }))
    expect(inAppBrowser(`${IPHONE} Mobile/15E148`)).toBe(false)
  })
})
