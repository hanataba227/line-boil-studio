// P4-3에서 구현
import type { RenderSpec } from './render'
import type { JobOptions } from './frame-client'
export async function encodeMp4(_src: ImageData, _spec: RenderSpec, _seed: number, _fps: number, _opts: JobOptions): Promise<Blob> {
  throw new Error('MP4 출력은 아직 지원하지 않습니다.')
}
