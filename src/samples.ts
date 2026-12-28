import type { ImageFile } from './types'
import windowUrl from './assets/samples/window.svg'
import vaseUrl from './assets/samples/vase.svg'
import seaUrl from './assets/samples/sea.svg'

/**
 * 그림을 넣기 전에 보여 주는 샘플. 화면에만 쓰고 state.imageFile에는 넣지 않는다
 * (받기, 일괄 처리, 저장된 설정, 통계에 섞이지 않게). 이름은 i18n(t.samples[id])
 */
export type SampleId = 'window' | 'vase' | 'sea'

const sample = (id: SampleId, dataUrl: string) => ({
  id,
  image: { name: id, width: 1600, height: 2000, dpi: null, dataUrl, format: 'PNG' } satisfies ImageFile,
})

export const SAMPLES = [sample('window', windowUrl), sample('vase', vaseUrl), sample('sea', seaUrl)]
