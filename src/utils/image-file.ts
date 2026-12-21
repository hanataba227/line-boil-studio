/**
 * File → ImageFile (업로드·붙여넣기·일괄 처리 공용)
 * 형식·크기 검사, dataURL, EXIF DPI, 이미지 크기
 */

import type { ImageFile } from '../types'

export interface ImageFileMessages {
  unsupported: string
  tooLarge: string
  readFailed: string
  loadFailed: string
}

export const MAX_FILE_SIZE = 20 * 1024 * 1024 // 20MB

export const ACCEPTED_TYPES: Record<string, ImageFile['format']> = {
  'image/png': 'PNG',
  'image/jpeg': 'JPG',
  'image/jpg': 'JPG',
  'image/webp': 'WebP',
}

export function parseDpiFromExif(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(null), 3000)

    const reader = new FileReader()
    reader.onerror = () => { clearTimeout(timeout); resolve(null) }
    reader.onload = (e) => {
      clearTimeout(timeout)
      try {
        const buf = e.target?.result as ArrayBuffer
        if (!buf) { resolve(null); return }
        const view = new DataView(buf)

        // JPEG: FF D8
        if (view.getUint8(0) !== 0xFF || view.getUint8(1) !== 0xD8) { resolve(null); return }

        let offset = 2
        while (offset < view.byteLength - 4) {
          if (view.getUint8(offset) !== 0xFF) { resolve(null); return }
          const marker = view.getUint8(offset + 1)
          const segLen = view.getUint16(offset + 2)

          // APP1 (EXIF) marker = 0xFFE1
          if (marker === 0xE1) {
            const exifOffset = offset + 4
            // Check "Exif\0\0"
            if (
              view.getUint8(exifOffset) === 0x45 &&
              view.getUint8(exifOffset + 1) === 0x78 &&
              view.getUint8(exifOffset + 2) === 0x69 &&
              view.getUint8(exifOffset + 3) === 0x66
            ) {
              const tiffOffset = exifOffset + 6
              const bigEnd = view.getUint16(tiffOffset) === 0x4D4D
              const ifdOffset = tiffOffset + view.getUint32(tiffOffset + 4, !bigEnd)
              const entries = view.getUint16(ifdOffset, !bigEnd)

              let xRes: number | null = null
              let unit: number | null = null

              for (let i = 0; i < entries; i++) {
                const entryOffset = ifdOffset + 2 + i * 12
                const tag = view.getUint16(entryOffset, !bigEnd)

                if (tag === 0x011A) {
                  // XResolution (RATIONAL: numerator/denominator)
                  const valOffset = tiffOffset + view.getUint32(entryOffset + 8, !bigEnd)
                  const num = view.getUint32(valOffset, !bigEnd)
                  const den = view.getUint32(valOffset + 4, !bigEnd)
                  xRes = den > 0 ? num / den : null
                } else if (tag === 0x0128) {
                  // ResolutionUnit (SHORT)
                  unit = view.getUint16(entryOffset + 8, !bigEnd)
                }
              }

              if (xRes != null && unit === 2) {
                resolve(Math.round(xRes))
              } else {
                resolve(null)
              }
              return
            }
          }

          offset += 2 + segLen
        }

        resolve(null)
      } catch {
        resolve(null)
      }
    }
    reader.readAsArrayBuffer(file)
  })
}

function readFileToDataUrl(file: File, errMsg: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      if (e.target?.result && typeof e.target.result === 'string') {
        resolve(e.target.result)
      } else {
        reject(new Error(errMsg))
      }
    }
    reader.onerror = () => reject(new Error(errMsg))
    reader.readAsDataURL(file)
  })
}

function getImageDimensions(dataUrl: string, errMsg: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => reject(new Error(errMsg))
    img.src = dataUrl
  })
}

/** 실패하면 사용자에게 보여줄 메시지로 Error를 던진다 */
export async function fileToImageFile(file: File, msg: ImageFileMessages): Promise<ImageFile> {
  const format = ACCEPTED_TYPES[file.type]
  if (!format) throw new Error(msg.unsupported)
  if (file.size > MAX_FILE_SIZE) throw new Error(msg.tooLarge)
  const [dataUrl, dpi] = await Promise.all([readFileToDataUrl(file, msg.readFailed), parseDpiFromExif(file)])
  const { width, height } = await getImageDimensions(dataUrl, msg.loadFailed)
  const name = file.name.replace(/\.[^/.]+$/, '') || 'pasted'
  return { name, width, height, dpi, dataUrl, format }
}
