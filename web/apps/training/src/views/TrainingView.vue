<script setup lang="ts">
import { computed } from 'vue'

import { trainingsApi, type ShotReplay } from '@/api'
import ReplayCard from '@/components/ReplayCard.vue'
import StatTile from '@/components/StatTile.vue'
import { useAsync } from '@/composables/useAsync'
import { formatDateTime, formatDuration, formatNumber, formatPercent, pocketLabel } from '@/lib/format'

const props = defineProps<{ id: number }>()

const stats = useAsync((signal) => trainingsApi.stats(props.id, signal), [() => props.id])
const shots = useAsync((signal) => trainingsApi.shots(props.id, { limit: 200 }, signal), [() => props.id])
const replays = useAsync((signal) => trainingsApi.replays(props.id, signal), [() => props.id])

const training = computed(() => stats.data.value?.training)
const s = computed(() => stats.data.value?.stats)

const replayByShot = computed(() => {
  const map = new Map<number, ShotReplay>()
  for (const r of replays.data.value?.items ?? []) map.set(r.shot_id, r)
  return map
})
</script>

<template>
  <section>
    <p v-if="stats.error.value" class="error">Не удалось загрузить: {{ stats.error.value.message }}</p>
    <p v-else-if="!training || !s" class="muted">Загрузка…</p>

    <template v-else>
      <h1>{{ training.title || `Тренировка #${training.id}` }}</h1>
      <p class="muted">
        {{ training.player_name ?? 'Игрок не указан' }} · стол {{ training.stream }} ·
        {{ formatDateTime(training.started_at) }} · {{ formatDuration(stats.data.value?.duration) }}
        <template v-if="training.status === 'active'"> · идёт</template>
      </p>

      <div class="tiles">
        <StatTile label="Удары" :value="s.shots" />
        <StatTile label="Реализация" :value="formatPercent(s.pot_rate)" :hint="`${s.pots} забито`" />
        <StatTile label="Лучшая серия" :value="s.best_streak" />
        <StatTile
          label="Близкие промахи"
          :value="s.near_misses"
          :hint="`слева ${s.near_miss_left} · справа ${s.near_miss_right}`"
        />
        <StatTile label="Биток в лузе" :value="s.in_offs" />
        <StatTile label="Средний угол резки" :value="`${formatNumber(s.avg_cut_angle, 0)}°`" />
      </div>

      <h2>По лузам</h2>
      <table>
        <thead>
          <tr>
            <th>Луза</th>
            <th>Забито</th>
            <th>Близко мимо</th>
            <th>Слева / справа</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in s.by_pocket" :key="p.pocket">
            <td>{{ pocketLabel[p.pocket] }}</td>
            <td>{{ p.pots }}</td>
            <td>{{ p.near_misses }}</td>
            <td>{{ p.near_miss_left }} / {{ p.near_miss_right }}</td>
          </tr>
        </tbody>
      </table>

      <h2>Удары</h2>
      <p class="muted">
        Схемы по координатам, которые увидела система. Наведите на удар, чтобы проиграть повтор.
      </p>
      <p v-if="shots.error.value" class="error">Не удалось загрузить удары: {{ shots.error.value.message }}</p>
      <!-- Без повторов удары всё равно показываем: номер, исход и забитые шары есть и без них. -->
      <p v-if="replays.error.value" class="error">
        Не удалось загрузить повторы: {{ replays.error.value.message }}
      </p>
      <div v-if="!shots.error.value && shots.data.value" class="shots">
        <ReplayCard
          v-for="shot in shots.data.value.items"
          :key="shot.id"
          :shot="shot"
          :replay="replayByShot.get(shot.id)"
          :replay-failed="!!replays.error.value"
        />
      </div>
    </template>
  </section>
</template>

<style scoped>
.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 12px;
  margin: 16px 0 24px;
}
.shots {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 12px;
}
</style>
