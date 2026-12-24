import { t } from '../copy'
import type { Indicator, IndicatorId, Judged, Options } from '../types/api'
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
// 옵션 값이 어느 만기 것인지. expiryType이 없는 이전 API 응답은 strikesExpiry가 있으면 주간이다
export function optionsState(o: Options | null) {
  if (!o) return 'missing'
  if (o.expiryType === undefined) return o.strikesExpiry ? 'weekly' : 'noWeekly'
  return o.expiryType === 'MONTHLY' ? 'monthly' : o.expiryType === 'WEEKLY' ? 'weekly' : 'noWeekly'
}
export const monthDay = (date: string | null | undefined) => date ? `${Number(date.slice(5,7))}/${Number(date.slice(8,10))}` : ''
// 점수가 값을 못 낸 지표 자리에 보여줄 월물 참고값. 보여줄 게 없으면 null
export function monthlyReference(o: Options | null, id: IndicatorId) {
  if (!o || optionsState(o) !== 'monthly') return null
  if (id === 'maxpain') return o.pain == null ? null : valueText({ id, value: o.pain })
  if (id !== 'walls' || (o.put == null && o.call == null)) return null
  return t('options.walls', { put: valueText({ id, value: o.put }), call: valueText({ id, value: o.call }) })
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
