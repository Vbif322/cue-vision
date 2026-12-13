// Виртуальный повтор удара: где был шар в момент t по событию shot_replay детектора.
// Координаты — в нормировке потока (EVENTS.md §1): x вдоль длинного борта, y вдоль
// короткого, оба от 0 до 1 по кромке сукна.

import type { ReplayBall, ReplayStatus, ReplayTable, ShotReplayEvent } from '@/api'

export interface BallAt {
  x: number
  y: number
  status: Exclude<ReplayStatus, null>
}

/** Последний отсчёт с times[i] <= t (двоичный поиск); до первого — 0. */
export function sampleIndex(times: number[], t: number): number {
  let lo = 0
  let hi = times.length - 1
  if (hi <= 0 || t <= times[0]) return 0
  if (t >= times[hi]) return hi
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (times[mid] <= t) lo = mid
    else hi = mid
  }
  return lo
}

export function statusAt(ball: ReplayBall, i: number): ReplayStatus {
  let status: ReplayStatus = null
  for (const [from, st] of ball.status) {
    if (from > i) break
    status = st
  }
  return status
}

/** Положение шара в момент t от начала повтора; null — шара в этот момент нет. */
export function ballAt(ball: ReplayBall, times: number[], t: number): BallAt | null {
  const i = sampleIndex(times, t)
  const status = statusAt(ball, i)
  if (status === null) return null
  if (ball.path.length === 1) {
    const p = ball.path[0]
    return p ? { x: p[0], y: p[1], status } : null
  }
  const a = ball.path[i]
  if (!a) return null
  const b = ball.path[i + 1]
  const span = times[i + 1] - times[i]
  if (!b || !(span > 0) || t <= times[i]) return { x: a[0], y: a[1], status }
  // Между отсчётами — по прямой: отсчёты идут по кадрам, глаз излома не заметит.
  const k = Math.min(1, (t - times[i]) / span)
  return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, status }
}

/** Пройденный к моменту t путь: непрерывные куски траектории до отсчёта t. */
export function trailUpTo(ball: ReplayBall, times: number[], t: number): [number, number][][] {
  if (ball.path.length < 2) return []
  const last = sampleIndex(times, t)
  const pieces: [number, number][][] = []
  let piece: [number, number][] = []
  for (let i = 0; i <= last; i++) {
    const p = ball.path[i]
    if (p) piece.push(p)
    else if (piece.length) {
      pieces.push(piece)
      piece = []
    }
  }
  const now = ballAt(ball, times, t)
  if (now && piece.length) piece.push([now.x, now.y])
  if (piece.length > 1) pieces.push(piece)
  return pieces
}

export function replayDuration(replay: ShotReplayEvent): number {
  return replay.times.length ? replay.times[replay.times.length - 1] : 0
}

/** Цвет шара на схеме. Незнакомый цвет (детектор не опознал) — серый. */
export const ballColors: Record<string, string> = {
  white: '#f5f2e8',
  red: '#c62828',
  yellow: '#f2c230',
  green: '#1f8a3e',
  brown: '#7a4a25',
  blue: '#1f5bc8',
  pink: '#f08db2',
  black: '#151515',
}

export const unknownBallColor = '#9aa09b'

// --- отрисовка схемы стола ---

export interface TableGeometry {
  aspect: number
  pockets: Record<string, [number, number]>
  pocketRadius: number
  /** Диаметр шара в долях длины поля. */
  ball: number
}

/** Геометрия стола из table_calibrated; без неё — турнирный стол. */
export function tableGeometry(t: ReplayTable | null | undefined): TableGeometry {
  return {
    aspect: t?.aspect && t.aspect > 1 ? t.aspect : 2,
    pockets: t?.pockets ?? { tl: [0, 0], tm: [0.5, 0], tr: [1, 0], bl: [0, 1], bm: [0.5, 1], br: [1, 1] },
    pocketRadius: t?.pocket_radius ?? 0.022,
    ball: t?.ball_diameter?.[0] ?? 0.0147,
  }
}

/** Доля ширины холста под дерево и борт вокруг поля. */
const RAIL = 0.04

/**
 * Нарисовать стол в момент t от начала повтора. Холст подгоняется под ширину
 * width в CSS-пикселях с учётом плотности экрана.
 */
export function drawReplay(el: HTMLCanvasElement, width: number, replay: ShotReplayEvent, table: TableGeometry, t: number) {
  const { aspect, pockets, pocketRadius, ball } = table
  const dpr = window.devicePixelRatio || 1
  const W = width
  const rail = Math.round(W * RAIL)
  const fieldW = W - 2 * rail
  const fieldH = fieldW / aspect
  const H = fieldH + 2 * rail
  if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) {
    el.width = Math.round(W * dpr)
    el.height = Math.round(H * dpr)
    el.style.height = `${H}px`
  }
  const ctx = el.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const px = (x: number) => rail + x * fieldW
  const py = (y: number) => rail + y * fieldH

  // Дерево, борта и сукно.
  ctx.globalAlpha = 1
  ctx.fillStyle = '#5b3b22'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#24622f'
  const cushion = rail * 0.45
  ctx.fillRect(rail - cushion, rail - cushion, fieldW + 2 * cushion, fieldH + 2 * cushion)
  ctx.fillStyle = '#2f7d3b'
  ctx.fillRect(rail, rail, fieldW, fieldH)

  // Линия дома и «D»: 737 и 292 мм на столе 3569 × 1778.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 1
  const baulk = px(737 / 3569)
  ctx.beginPath()
  ctx.moveTo(baulk, rail)
  ctx.lineTo(baulk, rail + fieldH)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(baulk, py(0.5), (292 / 3569) * fieldW, Math.PI / 2, (3 * Math.PI) / 2)
  ctx.stroke()

  ctx.fillStyle = '#0b0b0b'
  for (const [x, y] of Object.values(pockets)) {
    ctx.beginPath()
    ctx.arc(px(x), py(y), pocketRadius * fieldW, 0, 2 * Math.PI)
    ctx.fill()
  }

  const { times, balls } = replay
  const r = (ball / 2) * fieldW

  // Пройденный путь — под шарами.
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(1.5, r * 0.35)
  for (const b of balls) {
    ctx.strokeStyle = ballColors[b.color ?? ''] ?? unknownBallColor
    ctx.globalAlpha = 0.55
    for (const piece of trailUpTo(b, times, t)) {
      ctx.beginPath()
      ctx.moveTo(px(piece[0][0]), py(piece[0][1]))
      for (const [x, y] of piece.slice(1)) ctx.lineTo(px(x), py(y))
      ctx.stroke()
    }
  }

  for (const b of balls) {
    const at = ballAt(b, times, t)
    if (!at) continue
    // Шар, которого система не видит и не может достроить, — полупрозрачный;
    // ушедший в лузу — меньше и бледнее.
    ctx.globalAlpha = at.status === 'unconfirmed' ? 0.35 : at.status === 'pocket' ? 0.45 : 1
    const radius = at.status === 'pocket' ? r * 0.7 : r
    ctx.beginPath()
    ctx.arc(px(at.x), py(at.y), radius, 0, 2 * Math.PI)
    ctx.fillStyle = ballColors[b.color ?? ''] ?? unknownBallColor
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}
