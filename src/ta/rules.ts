import type { CategoryId, IndicatorId } from '../types/api'

// 응답 indicators는 평평한 26개라 범주로 묶는 건 프론트 몫이다(API.md 2절).
export const categoryOf: Record<IndicatorId, CategoryId> = {
  ma: 'trend', macd: 'trend', adx: 'trend', donchian: 'trend', ichimoku: 'trend',
  rsi: 'momentum', stochastic: 'momentum', roc: 'momentum',
  bollinger: 'volatility', squeeze: 'volatility', atr: 'volatility', rv: 'volatility',
  obv: 'volume', vr: 'volume', cmf: 'volume', relativeVolume: 'volume', vwap: 'volume', mfi: 'volume',
  highlow: 'levels', swing: 'levels',
  maxpain: 'positioning', walls: 'positioning',
  pcr: 'options', iv: 'options',
  sentiment: 'market', breadth: 'market',
}
// 표시용 문턱. 표(vote)는 백엔드가 매기고, 여기 값은 반올림·기준선·범위 막대에만 쓴다.
export const thresholds: Partial<Record<IndicatorId, readonly number[]>> = {
  rsi: [30,70], stochastic: [20,80], mfi: [20,80], adx: [25], macd: [0], roc: [0],
  bollinger: [0,1], vr: [70,300,450], cmf: [-0.05,0.05], relativeVolume: [1.5],
  pcr: [10,90], sentiment: [15,25,75,85], breadth: [40,60],
}
export type ChartView = { lens: CategoryId | null; indicator: IndicatorId | null }
export const defaultIndicator: Record<CategoryId, IndicatorId> = {
  trend:'ma', momentum:'rsi', volatility:'bollinger', volume:'obv', levels:'highlow',
  positioning:'walls', options:'pcr', market:'sentiment',
}
