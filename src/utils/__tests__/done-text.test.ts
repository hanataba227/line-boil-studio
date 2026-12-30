import { describe, it, expect } from 'vitest'
import { ja } from '../../i18n/ja'
import { ko } from '../../i18n/ko'
import { doneText } from '../done-text'

const file = (size: number, more = {}) => ({ blob: { size } as Blob, ...more })
const x = { place: 'x' as const, fewer: true, mp4: true, inApp: false }

describe('다 만든 뒤의 문장', () => {
  it('X용이 아니면 커도 용량만 알린다', () => {
    expect(doneText(file(20_000_000), ko, { ...x, place: null })).toBe('다 만들었어요 (19.1MB)')
  })

  it('X용 GIF는 5,000,000바이트와 15,000,000바이트를 넘을 때 안내가 달라진다', () => {
    expect(doneText(file(5_000_000), ko, x)).toBe('다 만들었어요 (4.8MB)')
    expect(doneText(file(5_000_001), ko, x)).toBe(
      '다 만들었어요 (4.8MB). X 앱에는 올라가지 않을 수 있어요. 그림 장수나 크기를 줄이거나 MP4로 받아 보세요.',
    )
    expect(doneText(file(15_000_000), ko, x)).toContain('X 앱에는 올라가지')
    expect(doneText(file(15_000_001), ko, x)).toContain('X에 올리기에는 너무 커요.')
  })

  it('할 수 없는 방법은 권하지 않는다', () => {
    const text = doneText(file(6_000_000), ko, { ...x, fewer: false, mp4: false })
    expect(text).toContain('크기를 줄여 보세요.')
    expect(text).not.toMatch(/장수|MP4/)
  })

  it('여러 개는 ZIP 크기가 아니라 파일 크기로 판단한다', () => {
    const small = Array(9).fill(1_000_000)
    expect(doneText(file(9_000_000, { done: 9, failed: 0, sizes: small }), ko, x)).toBe('9개를 만들었어요')
    expect(doneText(file(13_000_000, { done: 3, failed: 1, sizes: [1_000_000, 6_000_000, 6_000_000] }), ko, x)).toBe(
      '3개를 만들었어요. 1개는 만들지 못했어요. 이 중 2개는 X 앱에 올리기에 클 수 있어요.',
    )
    expect(doneText(file(6_000_000, { done: 1, failed: 0, sizes: [6_000_000] }), ko, x)).toContain('X 앱에는 올라가지')
  })

  it('X에 맞춰 줄였으면 무엇을 줄였는지 알린다', () => {
    const eased = { fitted: { eased: true } }
    const resized = { fitted: { eased: true, size: { width: 720, height: 900 } } }
    expect(doneText(file(4_000_000, eased), ko, x)).toBe('다 만들었어요 (3.8MB). X에 맞게 비슷한 색을 줄여 만들었어요.')
    expect(doneText(file(4_000_000, resized), ko, x)).toBe('다 만들었어요 (3.8MB). X에 맞게 크기를 줄여 만들었어요 (720 × 900).')
    expect(doneText(file(6_000_000, resized), ko, x)).toContain('X 앱에는 올라가지')
    expect(doneText(file(8_000_000, { done: 3, failed: 0, sizes: [1, 2, 3], fittedCount: 2 }), ko, x)).toBe(
      '3개를 만들었어요. 이 중 2개는 X에 맞게 줄여 만들었어요.',
    )
  })

  it('스티커는 자기 한도로 판단하고, 배경이 있다는 말이 먼저다', () => {
    const line = { ...x, place: 'line' as const }
    const discord = { ...x, place: 'discord' as const }
    expect(doneText(file(900_000), ko, line)).toBe('다 만들었어요 (879KB)')
    expect(doneText(file(900_000), ko, discord)).toBe(
      '다 만들었어요 (879KB). Discord에 올리기에는 너무 커요. 더 단순한 그림으로 만들어 보세요.',
    )
    expect(doneText(file(300_000, { fitted: { eased: true } }), ko, discord)).toContain('Discord에 맞게 비슷한 색을')
    expect(doneText(file(300_000, { fitted: { eased: true }, solid: true }), ko, line)).toMatch(/\)\. 그림에 배경이 있어요\./)
    expect(doneText(file(9_000_000, { done: 2, failed: 0, sizes: [1, 2_000_000] }), ko, line)).toBe(
      '2개를 만들었어요. 이 중 1개는 LINE에 올리기에는 너무 커요.',
    )
  })

  it('카카오는 받은 다음에 할 일을 알리고, 배경이 있다는 말이 먼저다', () => {
    const kakao = { ...x, place: null, kakao: 0.13 }
    expect(doneText(file(900_000), ko, kakao)).toBe(
      '다 만들었어요 (879KB). 컴퓨터에서 압축을 풀고 PNG를 카카오 WebP Animator에 모두 넣은 뒤, 전체 선택하고 재생 시간을 0.13초로 맞추세요.',
    )
    expect(doneText(file(900_000), ko, { ...kakao, kakao: 0.1 })).toContain('0.1초 그대로 두세요.')
    expect(doneText(file(900_000, { done: 3, failed: 0 }), ko, { ...kakao, kakao: 'mixed' })).toContain('폴더 이름에 적힌 초로')
    expect(doneText(file(900_000, { solid: true }), ko, kakao)).toMatch(/\)\. 그림에 배경이 있어요\./)
  })

  it('일본어는 일본어 마침표로 잇는다', () => {
    expect(doneText(file(4_000_000, { fitted: { eased: true } }), ja, x)).toContain('3.8MB）。Xに合わせて')
  })

  it('앱 안에서는 용량 대신 저장되지 않았을 때 할 일을 알린다', () => {
    const inApp = { ...x, inApp: true }
    expect(doneText(file(20_000_000), ko, inApp)).toBe('다 만들었어요 (19.1MB). 저장되지 않았다면 다른 브라우저로 열어 주세요.')
    expect(doneText(file(9_000_000, { done: 3, failed: 1 }), ko, inApp)).toBe(
      '3개를 만들었어요. 1개는 만들지 못했어요. 저장되지 않았다면 다른 브라우저로 열어 주세요.',
    )
  })
})
