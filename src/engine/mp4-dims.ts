/** 지원하지 않는 브라우저·해상도 — UI에서 안내 문구로 바꾼다 */
export const MP4_UNSUPPORTED = 'MP4_UNSUPPORTED'

/** H.264는 가로·세로가 짝수여야 한다 (mediabunny 없이 쓰는 크기 계산만 분리) */
export function evenDims(w: number, h: number): { w: number; h: number } {
  return { w: Math.max(2, w - (w % 2)), h: Math.max(2, h - (h % 2)) }
}

/** 이 브라우저가 WebCodecs 동영상 인코딩을 지원하는지 (MP4 옵션 표시 여부) */
export function supportsMp4(): boolean {
  return typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined'
}
