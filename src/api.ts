import type * as T from './types/api'

// 백엔드 응답 타입은 v1 DTO 이름 그대로 둔다
export type Range = { iv: number | null; ivExpiry: string | null; fallback: boolean | null; width: number | null; low: number | null; high: number | null; rvWidth: number | null }
export type Concentration = { expiry: string | null; maxPain: number | null; callWall: number | null; putWall: number | null }
export type Gex = {
  weekly: number | null; monthly: number | null; allExpiries: number | null
  regime: 'DAMPENING' | 'AMPLIFYING' | 'NO_DATA'; official: boolean
  contracts: number | null; contractMissingRate: number | null; oiMissingRate: number | null; atmMissing: boolean | null
  byStrike: Record<string, number> | null
}
export type Pcr = { volume: number | null; openInterest: number | null; volumeWeek: number | null; openInterestWeek: number | null; percentile: number | null }
export type Metric = {
  symbol: string; baseSession: string; targetSession: string; weekTargetSession: string
  baseClose: number | null; oiAsOfDate: string | null; oiDelayDays: number | null
  dayRange: Range; weekRange: Range; weekly: Concentration; monthly: Concentration
  gex: Gex; pcr: Pcr; dayEvent: boolean; weekEvent: boolean
}
export type Publication = { publicationId: number; baseSession: string; publishedAt: string | null; modelVersion: string }
export type EventItem = { date: string; type: 'EARNINGS' | 'FOMC' | 'CPI' | 'JOBS'; symbol: string | null; title: string | null }
export type SentimentComponent = { name: string; value: number | null; percentile: number | null; asOf: string | null; used: boolean }
export type Dashboard = {
  publication: Publication | null
  indexCards: Metric[]
  sectors: Metric[]
  sentiment: { score: number | null; usedCount: number; usedBitset: number; components: SentimentComponent[] } | null
  events: EventItem[]
}
export type SignalItem = { hypothesis: string; horizon: 'NEXT_DAY' | 'WEEK'; targetSession: string; signal: string; inputValue: number | null }
export type TickerDetail = { publication: Publication; metric: Metric | null; signals: SignalItem[]; events: EventItem[] }
export type HitRateRow = {
  subject: string; horizon: string; ivSource: string; regime: string | null; startDate: string
  total: number; scored: number; hits: number; up: number; upHits: number; down: number; downHits: number
  abstain: number; noData: number
  avgWidth: number | null; avgOutsideError: number | null; avgDistance: number | null; avgAbsReturn: number | null; avgRangePct: number | null
  hitRate: number | null; signalRate: number | null; abstainRate: number | null; missingRate: number | null
}
export type HitRates = { all: HitRateRow[]; excludingEvents: HitRateRow[] }
export type DailyRow = { targetSession: string; horizon: string; scored: number; hits: number }
export type Direction = 'UP' | 'DOWN' | 'FLAT' | 'HOLD'
export type JournalEntry = { symbol: string; targetSession: string; direction: Direction; memo: string | null; hit: boolean | null; actualReturn: number | null }

export class ApiError extends Error {
  status: number
  code: string | undefined
  constructor(status: number, code: string | undefined, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const ACCESS = 'accessToken'
const REFRESH = 'refreshToken'
const EMAIL = 'email'

// shortcut: 토큰을 localStorage에 둔다. XSS에 약하니 배포 전에 httpOnly 쿠키로 바꿀지 정한다
export const tokens = {
  access: () => localStorage.getItem(ACCESS),
  refresh: () => localStorage.getItem(REFRESH),
  // 토큰에 이메일이 없어서 로그인할 때 적어 둔 값을 계정 메뉴에 보여준다
  email: () => localStorage.getItem(EMAIL),
  save(t: { accessToken: string; refreshToken: string }) {
    localStorage.setItem(ACCESS, t.accessToken)
    localStorage.setItem(REFRESH, t.refreshToken)
  },
  clear() {
    localStorage.removeItem(ACCESS)
    localStorage.removeItem(REFRESH)
    localStorage.removeItem(EMAIL)
  },
}

// 로그인이 필요한 건 판단 기록과 계정 요청뿐이다. 공개 GET에 만료 토큰이 붙으면 백엔드가 공개 경로도 401을 내서 아예 안 붙인다
const needsLogin = (method: string, path: string) => method !== 'GET' || path.startsWith('/api/journals')

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const access = needsLogin(method, path) && tokens.access()
  if (access) headers.Authorization = `Bearer ${access}`

  let res: Response
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw new ApiError(0, undefined, '서버에 연결하지 못했습니다. 네트워크를 확인해 주세요.')
  }
  const json = await res.json().catch(() => null)
  if (!res.ok) {
    const error = json?.error
    throw new ApiError(res.status, error?.code, error?.message ?? `요청 실패 (${res.status})`)
  }
  return json?.data as T
}

let reissuing: Promise<boolean> | null = null

// 액세스 토큰이 만료되면 리프레시 토큰으로 한 번만 다시 받는다
async function reissue(): Promise<boolean> {
  const refreshToken = tokens.refresh()
  if (!refreshToken) return false
  const run = async () => {
    // 기다리는 동안 다른 탭이 먼저 다시 받았으면 그 토큰을 쓴다
    if (tokens.refresh() !== refreshToken) return tokens.refresh() !== null
    try {
      tokens.save(await send('POST', '/api/auth/reissue', { refreshToken }))
      return true
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) throw e
      tokens.clear()
      return false
    }
  }
  // 백엔드는 사용자당 리프레시 토큰 하나를 돌려 써서, 탭 둘이 동시에 다시 받으면 늦은 쪽이 실패한다
  return navigator.locks ? navigator.locks.request('option-reissue', run) : run()
}

export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  // 백엔드 없이 화면을 띄울 때(F3). 배포 빌드는 DEV가 false라 fixtures가 묶음에서 빠진다
  if (import.meta.env.DEV && import.meta.env.VITE_FIXTURE && (method === 'GET' || method === 'PUT')) {
    // 주소의 ?fixture=<상태>가 VITE_FIXTURE를 덮는다. 앱 안 링크는 쿼리를 안 넘겨서 같은 탭에선 기억해 둔다
    const query = new URLSearchParams(window.location.search).get('fixture')
    if (query) sessionStorage.setItem('fixture', query)
    const state = sessionStorage.getItem('fixture') ?? import.meta.env.VITE_FIXTURE
    const data = (await import('./fixtures')).fixture(state, method, path, body)
    if (data === undefined) throw new ApiError(404, 'FIXTURE', `고정 응답이 없습니다(fixture=${state}): ${method} ${path}`)
    return data as T
  }
  try {
    return await send<T>(method, path, body)
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401 || !needsLogin(method, path)) throw e
    reissuing ??= reissue().finally(() => { reissuing = null })
    if (!(await reissuing)) {
      if (!path.startsWith('/api/journals')) throw e
      const next = window.location.pathname.slice(import.meta.env.BASE_URL.length - 1) + window.location.search
      window.location.href = `${import.meta.env.BASE_URL}login${next === '/' ? '' : `?next=${encodeURIComponent(next)}`}`
      throw e
    }
    return send<T>(method, path, body)
  }
}

export const api = {
  login: async (email: string, password: string) => {
    tokens.save(await send('POST', '/api/auth/login', { email, password }))
    localStorage.setItem(EMAIL, email)
  },
  signUp: (email: string, password: string) => send<void>('POST', '/api/auth/sign-up', { email, password }),
  logout: () => request<void>('POST', '/api/auth/logout'),
  withdraw: () => request<void>('DELETE', '/api/auth/withdraw'),
  dashboard: () => request<Dashboard>('GET', '/api/dashboard'),
  search: (q: string) => request<{ symbol: string; name: string | null }[]>('GET', `/api/tickers?q=${encodeURIComponent(q)}`),
  ticker: (symbol: string) => request<TickerDetail>('GET', `/api/tickers/${encodeURIComponent(symbol)}`),
  hitRates: (group: string, weekday: string) => {
    const params = new URLSearchParams()
    if (group) params.set('group', group)
    if (weekday) params.set('issuedWeekday', weekday)
    return request<HitRates>('GET', `/api/hit-rates?${params}`)
  },
  daily: (subject: string) => request<DailyRow[]>('GET', `/api/hit-rates/daily?subject=${encodeURIComponent(subject)}`),
  journals: () => request<JournalEntry[]>('GET', '/api/journals?limit=50'),
  saveJournal: (entry: { symbol: string; targetSession: string; direction: Direction; memo: string }) =>
    request<JournalEntry>('PUT', '/api/journals', entry),
}

// 새 계약(types/api.ts, docs/ta-redesign/API.md) 클라이언트. 옛 페이지가 다 옮겨 오면 위 api의 옛 함수는 지운다
export const oa = {
  dashboard: () => request<T.Dashboard>('GET', '/api/dashboard'),
  ticker: (symbol: string) => request<T.TickerDetail>('GET', `/api/tickers/${encodeURIComponent(symbol)}`),
  chart: (symbol: string) => request<T.Chart>('GET', `/api/tickers/${encodeURIComponent(symbol)}/chart`),
  tickers: (q?: string) => request<T.TickerItem[]>('GET', q ? `/api/tickers?q=${encodeURIComponent(q)}` : '/api/tickers'),
  // null은 '전체'라 파라미터를 뺀다
  hitRates: (scope: T.VerifyScope) => {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(scope)) if (value != null) params.set(key, String(value))
    return request<T.HitRates>('GET', `/api/hit-rates?${params}`)
  },
  journals: () => request<T.Journals>('GET', '/api/journals'),
  saveJournal: (entry: T.JournalRequest) => request<T.JournalEntry>('PUT', '/api/journals', entry),
}
