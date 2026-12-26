import { http } from './http'
import type { Detector, List } from './types'

export const detectorsApi = {
  list: (signal?: AbortSignal) => http.get<List<Detector>>('/detectors', undefined, signal),
}
