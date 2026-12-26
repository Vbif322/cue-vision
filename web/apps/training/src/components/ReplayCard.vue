<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import type { Shot, ShotReplay } from '@/api'
import { formatTime, outcomeLabel } from '@/lib/format'
import { drawReplay, replayDuration, tableGeometry } from '@/lib/replay'

const props = defineProps<{ shot: Shot; replay?: ShotReplay; replayFailed?: boolean }>()

/** Пауза в конце круга, чтобы успеть рассмотреть, где остановились шары. */
const HOLD_S = 0.8

const box = ref<HTMLDivElement>()
const canvas = ref<HTMLCanvasElement>()
const width = ref(0)
const playing = ref(false)
const time = ref(0)

const table = computed(() => tableGeometry(props.replay?.table))
const duration = computed(() => (props.replay ? replayDuration(props.replay.replay) : 0))

function draw() {
  if (!canvas.value || !props.replay || width.value <= 0) return
  // В покое — итог удара: шары на местах и весь пройденный путь.
  const t = playing.value ? Math.min(time.value, duration.value) : duration.value
  drawReplay(canvas.value, width.value, props.replay.replay, table.value, t)
}

// --- проигрывание, 1× ---

let frame = 0
let last = 0

function tick(now: number) {
  const dt = last ? (now - last) / 1000 : 0
  last = now
  time.value += dt
  // Круг: удар, пауза на итоге, снова с начала — пока курсор на карточке.
  if (time.value > duration.value + HOLD_S) time.value = 0
  frame = requestAnimationFrame(tick)
}

function start() {
  if (!props.replay || playing.value) return
  time.value = 0
  last = 0
  playing.value = true
  frame = requestAnimationFrame(tick)
}

function stop() {
  cancelAnimationFrame(frame)
  playing.value = false
}

// На сенсорном экране наведения нет: касание включает и выключает.
function toggle() {
  if (playing.value) stop()
  else start()
}

watch([time, playing, width, () => props.replay, canvas], draw, { flush: 'post' })

let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    width.value = Math.floor(entry.contentRect.width)
  })
  if (box.value) observer.observe(box.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  stop()
})
</script>

<template>
  <article
    class="card"
    :class="{ 'card--muted': shot.status !== 'closed', 'card--playing': playing }"
    :tabindex="replay ? 0 : -1"
    @mouseenter="start"
    @mouseleave="stop"
    @focus="start"
    @blur="stop"
    @touchstart.passive="toggle"
  >
    <div ref="box" class="card__table">
      <canvas v-if="replay" ref="canvas" />
      <div v-else class="card__empty muted">{{
        shot.status === 'open' ? 'Удар идёт…' : replayFailed ? 'Повтор не загрузился' : 'Повтора нет'
      }}</div>
    </div>
    <header class="card__head">
      <span class="card__no">№ {{ shot.shot_no }}</span>
      <span class="muted">{{ formatTime(shot.started_at) }}</span>
      <span class="card__outcome">
        <template v-if="shot.status === 'rejected'">не удар</template>
        <template v-else-if="shot.status === 'aborted'">прерван</template>
        <span v-else-if="shot.outcome" :class="`outcome outcome--${shot.outcome}`">
          {{ outcomeLabel[shot.outcome] }}
        </span>
      </span>
    </header>
    <p class="card__detail muted">
      <template v-if="shot.status === 'rejected'">{{ shot.reject_reason }}</template>
      <template v-else>
        контакт: {{ shot.first_contact ?? '—' }} · забиты: {{ shot.pocketed.join(', ') || '—' }}
      </template>
    </p>
  </article>
</template>

<style scoped>
.card {
  min-width: 0;
  padding: 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  outline: none;
}
.card--playing,
.card:focus-visible {
  border-color: var(--accent);
}
.card--muted {
  opacity: 0.6;
}
.card__table canvas {
  display: block;
  width: 100%;
  border-radius: 4px;
}
.card__empty {
  display: grid;
  place-items: center;
  aspect-ratio: 2 / 1;
  border: 1px dashed var(--border);
  border-radius: 4px;
  font-size: 13px;
}
.card__head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-top: 6px;
  font-variant-numeric: tabular-nums;
}
.card__no {
  font-weight: 500;
  color: var(--text-strong);
}
.card__outcome {
  margin-left: auto;
}
.card__detail {
  margin: 2px 0 0;
  overflow: hidden;
  font-size: 13px;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.outcome--pot {
  color: var(--pot);
  font-weight: 500;
}
.outcome--miss,
.outcome--in_off {
  color: var(--miss);
}
</style>
