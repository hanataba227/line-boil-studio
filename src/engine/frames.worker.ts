/**
 * 렌더·인코딩 Web Worker — 메인 스레드를 막지 않도록 모든 픽셀 작업을 여기서 한다.
 */

import { executeJob, type JobMessage, type JobRequest } from './job'

self.onmessage = (e: MessageEvent<JobRequest>) => {
  executeJob(e.data, (msg: JobMessage, transfer: Transferable[] = []) => {
    self.postMessage(msg, { transfer })
  })
}
