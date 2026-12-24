// 개발용 고정 응답(F3). api.ts가 VITE_FIXTURE일 때만 동적으로 불러서 배포 묶음에는 안 들어간다.
// 상태 파일은 mockup에서 npm run fixtures로 만든다. 상태 파일에 없는 응답은 normal을 쓴다.
import type { Chart, Dashboard, HitRates, Screener, ScreenerItem, TickerDetail, TickerItem } from '../types/api'
import * as normal from './normal'
import * as noOptions from './no-options'
import * as cpi from './cpi'
import * as earnings from './earnings'
import * as pending from './pending'
import * as early from './early'
import * as verdicts from './verdicts'
import * as afterClose from './afterClose'
import { hash, trading } from './trading'

type FixtureSet = Partial<{
  dashboard: Dashboard
  details: Record<string, TickerDetail>
  charts: Record<string, Chart>
  hitRates: Record<string, HitRates>
  tickers: TickerItem[]
}>
// 이번 주 만기가 없는 두 상태는 normal의 AAPL·SPY에서 만든다. monthly의 SPY는 월물 맥스페인까지 빈 경우
function noWeeklyExpiry(expiryType: 'MONTHLY' | null): FixtureSet {
  return { details: { ...normal.details, ...Object.fromEntries((['AAPL', 'SPY'] as const).map(symbol => {
    const d: TickerDetail = normal.details[symbol], o = d.options!
    const vote = d.analysis.categories.find(c => c.id === 'positioning')!.value!, side = vote > 0 ? 'up' : vote < 0 ? 'down' : 'neutral'
    const values = expiryType ? { strikesExpiry: '2026-12-18', pain: symbol === 'SPY' ? null : o.pain }
      : { strikesExpiry: null, put: null, pain: null, call: null, gex: null, strikes: [] }
    return [symbol, { ...d,
      analysis: { ...d.analysis, valid: d.analysis.valid - 1, [side]: d.analysis[side] - 1, categories: d.analysis.categories.map(c => c.id === 'positioning' ? { ...c, value: null } : c) },
      indicators: d.indicators.map(i => i.id === 'maxpain' || i.id === 'walls' ? { ...i, value: null, extra: null, vote: null } : i),
      options: { ...o, expiryType, sigma: null, low: null, high: null, ...values } }]
  })) } }
}

// reference는 no-options와 같은 파일이다(NVDA가 5/8 참고값).
// halted·new는 모의투자 쪽 상황이고(trading.ts) 나머지 응답은 normal이다
const states: Record<string, FixtureSet> = { normal, 'no-options': noOptions, reference: noOptions, cpi, earnings, pending, early, verdicts, afterClose, halted: normal, new: normal, monthly: noWeeklyExpiry('MONTHLY'), 'no-expiry': noWeeklyExpiry(null) }
const fallback: Required<FixtureSet> = normal

// 차트가 없는 종목의 가짜 20일 종가. 종목마다 늘 같고 close로 끝난다
function walk(symbol: string, close: number) {
  let x = hash(symbol)
  const drift = (x % 21 - 10) / 1000, values = [close]
  while (values.length < 20) { x = x * 48271 % 2147483647; values.unshift(Math.round(values[0] / (1 + drift + (x / 2147483647 - .5) * .02) * 100) / 100) }
  return values
}

// 종목 찾기 응답. 오늘 시장·상세 고정 응답에 나오는 종목을 모은다
function screener(set: FixtureSet): Screener {
  const dashboard = set.dashboard ?? fallback.dashboard
  type Row = Pick<ScreenerItem, 'symbol' | 'name' | 'group' | 'grade' | 'score' | 'categories'> & Partial<Pick<ScreenerItem, 'split' | 'close'>>
  const rows = new Map<string, Row>(), add = (row: Row) => rows.set(row.symbol, { ...rows.get(row.symbol), ...row })
  // 뒤에 넣은 값이 이긴다. 오늘 시장 값이 상세 표본보다 그 상태에 맞다
  Object.values({ ...fallback.details, ...set.details }).forEach(d => add(d.analysis))
  dashboard.changes.forEach(c => add({ symbol: c.symbol, name: c.name, group: c.group, ...c.current }))
  ;[...dashboard.indices, ...dashboard.sectors].forEach(add)
  const items = [...rows.values()].map(({ symbol, name, group, grade, score, split = false, close, categories }): ScreenerItem => {
    const bars = (set.charts?.[symbol] ?? fallback.charts[symbol])?.bars, last = close ?? bars?.at(-1)?.close ?? 40 + hash(symbol) % 400
    const recentCloses = bars?.slice(-20).map(b => b.close) ?? walk(symbol, last), [before, now] = recentCloses.slice(-2)
    const prior = dashboard.changes.find(c => c.symbol === symbol)?.prior ?? null
    return { symbol, name, group, grade, score, split, close: last, changePercent: (now - before) / before * 100, recentCloses, categories, prior }
  }).sort((a, b) => b.score - a.score)
  return { publication: dashboard.publication, changesSince: dashboard.changesSince, items }
}

// 없으면 undefined. api.ts가 404로 바꾼다.
export function fixture(state: string, method: string, path: string, body: unknown): unknown {
  const set = states[state]
  if (!set) return undefined
  const [pathname, search] = path.split('?'), query = new URLSearchParams(search)
  if (pathname.startsWith('/api/trading/')) return trading(state, method, pathname, query, body, screener(set).items, { ...fallback.charts, ...set.charts })
  if (pathname === '/api/tickers/screener') return screener(set)
  if (pathname === '/api/dashboard') return set.dashboard ?? fallback.dashboard
  if (pathname === '/api/hit-rates') {
    // 생성 스크립트와 같은 키: horizon·mode는 기본값을 채우고 나머지는 계약 순서로.
    query.set('horizon', query.get('horizon') ?? '5')
    query.set('mode', query.get('mode') ?? 'LIVE')
    const key = ['horizon', 'mode', 'group', 'event', 'valid', 'state'].filter(k => query.has(k)).map(k => `${k}=${query.get(k)}`).join('&')
    return set.hitRates?.[key] ?? fallback.hitRates[key]
  }
  if (pathname === '/api/tickers') {
    const q = query.get('q')?.trim().toUpperCase()
    return q ? fallback.tickers.filter(t => t.symbol.startsWith(q)).slice(0, 20) : fallback.tickers
  }
  const [, symbol, chart] = pathname.match(/^\/api\/tickers\/([^/]+)(\/chart)?$/) ?? []
  if (!symbol) return undefined
  const key = decodeURIComponent(symbol).toUpperCase()
  return chart ? set.charts?.[key] ?? fallback.charts[key] : set.details?.[key] ?? fallback.details[key]
}
