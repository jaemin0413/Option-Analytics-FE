import type * as T from './types/api'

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

// 로그인이 필요한 건 모의투자와 계정 요청뿐이다. 공개 GET은 토큰이 만료되거나 잘못돼도 200이라 토큰을 붙이지 않는다(API.md 공통)
const needsLogin = (method: string, path: string) => method !== 'GET' || path.startsWith('/api/trading')

// 백엔드 Double이 NaN·무한대면 JSON에 문자열로 온다. 그대로 두면 toFixed에서 화면이 죽어서 값 없음으로 바꾼다
export const parseBody = (text: string) => JSON.parse(text, (_, v) => v === 'NaN' || v === 'Infinity' || v === '-Infinity' ? null : v)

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
  const json = await res.text().then(parseBody).catch(() => null)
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

// quiet: 둘러보기만 하는 화면이 곁들여 부를 때. 세션이 끝났어도 로그인 화면으로 보내지 않는다
export async function request<T>(method: string, path: string, body?: unknown, quiet = false): Promise<T> {
  // 백엔드 없이 화면을 띄울 때(F3). 배포 빌드는 DEV가 false라 fixtures가 묶음에서 빠진다
  if (import.meta.env.DEV && import.meta.env.VITE_FIXTURE && (method === 'GET' || path.startsWith('/api/trading'))) {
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
      if (quiet || !path.startsWith('/api/trading')) throw e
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
}

// 새 계약(types/api.ts, docs/ta-redesign/API.md) 클라이언트. 계정 요청은 위 api에 남겼다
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
  screener: () => request<T.Screener>('GET', '/api/tickers/screener'),
  account: (quiet?: boolean) => request<T.Account>('GET', '/api/trading/account', undefined, quiet),
  openAccount: (initialCashCents: number) => request<T.Account>('POST', '/api/trading/account', { initialCashCents }),
  orders: () => request<T.Order[]>('GET', '/api/trading/orders?limit=50'),
  placeOrder: (order: T.OrderRequest) => request<T.Order>('POST', '/api/trading/orders', order),
  cancelOrder: (clientOrderId: string) => request<T.Order>('DELETE', `/api/trading/orders/${clientOrderId}`),
  signalReport: () => request<T.SignalReport>('GET', '/api/trading/signal-report'),
  quote: (symbol: string) => request<T.Quote>('GET', `/api/trading/quotes/${encodeURIComponent(symbol)}`),
  minuteBars: (symbol: string, days: 1 | 5) => request<T.MinuteBars>('GET', `/api/trading/quotes/${encodeURIComponent(symbol)}/bars?days=${days}`),
}
