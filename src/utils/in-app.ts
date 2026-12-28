import { matches } from './motion'

/** 이름을 밝히는 앱 */
const APPS = /KAKAOTALK|Instagram|\bFBA[NV]\b|FB_IAB|MetaIAB|\bLine\/|NAVER\(inapp|\bTwitter\b|musical_ly|\btrill_|BytedanceWebview|DaumApps|Snapchat/i
const ANDROID_WEBVIEW = /; wv\)/
/** 아이폰의 브라우저는 모두 Safari/를 적고, 앱 안의 화면은 적지 않는다. 아이패드는 자신을 Macintosh라고 적는다 */
const IOS_WEBVIEW = /\((?:iPhone|iPad|iPod|Macintosh)(?!.*(?:Safari|Firefox)\/)/

/** 카카오톡이나 인스타그램처럼 다른 앱 안에서 열린 화면인가. 파일을 저장하지 못할 수 있다 */
export function inAppBrowser(ua = navigator.userAgent): boolean {
  // 홈 화면에 설치한 앱도 Safari/를 적지 않는다
  if (matches('(display-mode: standalone)')) return false
  return APPS.test(ua) || ANDROID_WEBVIEW.test(ua) || IOS_WEBVIEW.test(ua)
}
