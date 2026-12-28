/** 저장 확인 창에 늦게 답해도 받을 수 있게 파일 주소를 살려 두는 시간 */
const KEEP_MS = 60_000

export function saveUrl(url: string, filename: string): void {
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
}

export function revokeLater(url: string): void {
  setTimeout(() => URL.revokeObjectURL(url), KEEP_MS)
}

/** Blob을 파일로 저장 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  saveUrl(url, filename)
  revokeLater(url)
}
