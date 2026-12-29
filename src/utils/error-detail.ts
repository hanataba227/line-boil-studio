import type { Messages } from '../i18n'

/**
 * 엔진이 던진 오류를 화면의 언어로 바꾼다.
 * 엔진은 IMAGE_LOAD 같은 코드를 던지고, 코드 뒤에 ": 자세한 내용"이 붙을 수 있다.
 * 코드가 없는 내부 오류는 한국어로 적혀 있으므로 다른 언어의 화면에는 그대로 내보내지 않는다.
 */
export function errorDetail(t: Messages, raw: string): string {
  const [code] = raw.split(':')
  if (Object.keys(t.errors).includes(code)) return t.errors[code as keyof Messages['errors']]
  return t.lang !== 'ko' && /[가-힣]/.test(raw) ? t.errors.UNKNOWN : raw
}
