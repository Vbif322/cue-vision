import { onScopeDispose } from 'vue'

/**
 * Повторять fn раз в ms, пока enabled() и вкладка видна. Следующий вызов ждёт конца
 * предыдущего, поэтому медленный ответ не копит запросы.
 */
export function usePolling(fn: () => Promise<unknown>, ms: number, enabled: () => boolean = () => true) {
  let stopped = false
  let timer: ReturnType<typeof setTimeout> | undefined

  async function tick() {
    try {
      if (enabled() && !document.hidden) await fn()
    } finally {
      if (!stopped) timer = setTimeout(tick, ms)
    }
  }

  timer = setTimeout(tick, ms)
  onScopeDispose(() => {
    stopped = true
    clearTimeout(timer)
  })
}
