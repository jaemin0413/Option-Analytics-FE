// 개발용 고정 응답(F3). api.ts가 VITE_FIXTURE일 때만 동적으로 불러서 배포 묶음에는 안 들어간다.
// 상태 파일은 mockup에서 npm run fixtures로 만든다. 상태 파일에 없는 응답은 normal을 쓴다.
import type { Chart, Dashboard, HitRates, JournalEntry, JournalRequest, Journals, TickerDetail, TickerItem } from '../types/api'
import * as normal from './normal'
import * as noOptions from './no-options'
import * as cpi from './cpi'
import * as earnings from './earnings'
import * as pending from './pending'
import * as early from './early'
import * as prepublish from './prepublish'
import * as verdicts from './verdicts'
import * as afterClose from './afterClose'

type FixtureSet = Partial<{
  dashboard: Dashboard
  details: Record<string, TickerDetail>
  charts: Record<string, Chart>
  hitRates: Record<string, HitRates>
  journals: Journals
  journalSaved: JournalEntry
  tickers: TickerItem[]
}>
// reference는 no-options와 같은 파일이다(NVDA가 5/8 참고값).
const states: Record<string, FixtureSet> = { normal, 'no-options': noOptions, reference: noOptions, cpi, earnings, pending, early, prepublish, verdicts, afterClose }
const fallback: Required<FixtureSet> = normal

// 없으면 undefined. api.ts가 404로 바꾼다.
export function fixture(state: string, method: string, path: string, body: unknown): unknown {
  const set = states[state]
  if (!set) return undefined
  const [pathname, search] = path.split('?'), query = new URLSearchParams(search)
  // shortcut: 저장은 상태 없이 요청 값만 덮어 돌려준다. appJudgment는 SPY 값 그대로고 GET 목록에도 안 들어간다
  if (method === 'PUT') return pathname === '/api/journals' ? { ...(set.journalSaved ?? fallback.journalSaved), ...(body as JournalRequest) } : undefined
  if (pathname === '/api/dashboard') return set.dashboard ?? fallback.dashboard
  if (pathname === '/api/journals') return set.journals ?? fallback.journals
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
