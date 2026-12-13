import { http } from './http'
import type { ShotReplay } from './types'

export const shotsApi = {
  /** Траектории шаров удара для виртуального повтора; 404 — детектор повтор не присылал. */
  replay: (id: number, signal?: AbortSignal) => http.get<ShotReplay>(`/shots/${id}/replay`, undefined, signal),
}
