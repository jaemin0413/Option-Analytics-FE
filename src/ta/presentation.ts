import type { GradeId, Indicator, Judged } from '../types/api'
import { thresholds } from './rules'

// calib-v1 경계. 등급은 백엔드가 매기고, 여기 값은 점수 점 위치와 과반 안내에만 쓴다.
export const calibration = { side: 6, strong: 16.9 } as const
export function scorePosition(data: Pick<Judged, 'score' | 'grade'>) {
  const { side, strong } = calibration
  const score = Math.max(-100, Math.min(100, data.score)), magnitude = Math.abs(score)
  if (data.grade === 'REFERENCE') return null
  if (data.grade === 'NEUTRAL') return 35 + (score + side) / (2 * side) * 30
  if (data.grade === 'STRONG_UP') return 85 + (magnitude - strong) / (100 - strong) * 15
  if (data.grade === 'STRONG_DOWN') return 15 - (magnitude - strong) / (100 - strong) * 15
  const fraction = Math.min(1, (magnitude - side) / (strong - side))
  return data.grade === 'UP' ? 65 + fraction * 20 : 35 - fraction * 20
}
export const side = (score: number) => score > 0 ? 'up' : score < 0 ? 'down' : 'flat'

export function strongest(category: { value: number | null; indicators: Indicator[] }) {
  return category.indicators.filter(i => !i.displayOnly && i.vote != null &&
    (!category.value || Math.sign(i.vote) === Math.sign(category.value)))
    .sort((a,b) => Math.abs(b.vote!) - Math.abs(a.vote!))[0]
}
export function reasonValue(indicator: Indicator) {
  return indicator.vote != null && indicator.vote < 0 && ['swing','walls','highlow'].includes(indicator.id)
    ? indicator.extra ?? null : indicator.value
}
export function valueText(indicator: Pick<Indicator, 'id' | 'value'>, value = indicator.value) {
  if (value == null) return '—'
  if (Math.abs(value) > 1e6) return (value / 1e6).toFixed(1) + 'm'
  let digits = indicator.id === 'cmf' ? 3 : ['bollinger','atr','rv','macd','roc','relativeVolume'].includes(indicator.id) ? 2 :
    ['swing','walls','highlow','maxpain','ma','vwap','donchian','ichimoku'].includes(indicator.id) ? 2 : 1
  // Do not round a just-inside observation onto or across a voting threshold.
  while (digits < 12 && (thresholds[indicator.id] ?? []).some(limit => value !== limit &&
    Math.sign(value-limit) !== Math.sign(Number(value.toFixed(digits))-limit))) digits++
  return Number(value.toFixed(digits)).toString()
}

const rank: Partial<Record<GradeId, number>> = { STRONG_DOWN: -2, DOWN: -1, NEUTRAL: 0, UP: 1, STRONG_UP: 2 }
// Reasons must point the same way as the grade change: flips toward it first, else the biggest moves toward it.
export function changedCategories(current: Judged, prior: Judged) {
  const sign = Math.sign((rank[current.grade] ?? 0) - (rank[prior.grade] ?? 0)) || Math.sign(current.score - prior.score) || 1
  const moved = current.categories.map(c => {
    const before = prior.categories.find(p => p.id === c.id)?.value ?? 0, now = c.value ?? 0
    return { c, d: (now - before) * sign, flipped: Math.sign(now) !== Math.sign(before) }
  }).sort((a, b) => b.d - a.d)
  const toward = moved.filter(m => m.d > 0), flipped = toward.filter(m => m.flipped)
  return (flipped.length ? flipped : toward.length ? toward : moved).slice(0, 2).map(m => m.c)
}
