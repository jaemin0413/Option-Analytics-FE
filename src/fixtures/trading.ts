// 개발용 모의투자 서버 흉내. 상태는 메모리에만 있어 새로고침하면 처음으로 돌아간다. 지금 시각은 2026-12-03 03:12(KST)로 고정.
// 드문 상황 만들기
//  · 503 T009(접수 시간 초과): 아무 종목이나 $999 매수. 주문은 접수됐고, '같은 주문 다시 시도'를 누르면 그 주문이 돌아온다
//  · 409 T007(취소 마감): 처음부터 있는 QQQ 매도 대기 주문을 취소
//  · halted(분할 의심 정지): 주소에 ?fixture=halted. NVDA 시세·평가가 멈추고 계좌 평가 합계가 '—'
//  · 계좌 없음(T002): 주소에 ?fixture=new
//  · 거절: 현금보다 큰 금액 매수
// 넣은 주문은 8초 뒤 체결된 것으로 본다(실제는 15~20분). 화면은 30초마다 또는 새로고침 때 다시 읽는다
import { ApiError } from '../api'
import type { Account, Chart, MinuteBar, MinuteBars, Order, OrderRequest, Position, Quote, ScreenerItem, SignalReport } from '../types/api'

type Held = { quantity: number; cost: number }
export const hash = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 2147483647, 7)
const round6 = (n: number) => Math.round(n * 1e6) / 1e6, floor6 = (n: number) => Math.floor(n * 1e6 + 1e-6) / 1e6
const NOW = '2026-12-02T18:12:00Z', ELIGIBLE = '2026-12-02T18:13:00Z'
const minuteAfter = (iso: string) => new Date(Math.floor(Date.parse(iso) / 6e4 + 1) * 6e4).toISOString()

function o(id: number, symbol: string, side: 'BUY' | 'SELL', acceptedAt: string, size: number, status: Order['status'], fillPrice: number | null = null, rejectReason: Order['rejectReason'] = null): Order {
  const eligibleFrom = minuteAfter(acceptedAt), fillQuantity = fillPrice == null ? null : side === 'SELL' ? size : floor6(size / 100 / fillPrice)
  return { orderId: id, clientOrderId: 'seed-' + id, symbol, side, amountCents: side === 'BUY' ? size : null, quantity: side === 'SELL' ? size : null, status, rejectReason,
    acceptedAt, eligibleFrom, closedAt: status === 'OPEN' ? null : eligibleFrom, fillBarAt: fillPrice == null ? null : eligibleFrom, fillPrice, fillQuantity,
    fillCents: fillPrice == null ? null : Math.round(fillQuantity! * fillPrice * 100) }
}

let account: { cash: number; reserved: number; realized: number; held: Record<string, Held> } | null = {
  cash: 3330074, reserved: 100000, realized: 4290,
  held: { NVDA: { quantity: 28.063874, cost: 517340 }, SPY: { quantity: 4.986948, cost: 356876 }, QQQ: { quantity: 6.102956, cost: 400000 }, AAPL: { quantity: 8.644287, cost: 300000 } } }
let orders: Order[] = [
  o(10, 'AAPL', 'BUY', '2026-12-02T18:11:00Z', 100000, 'OPEN'), o(9, 'QQQ', 'SELL', '2026-12-02T18:05:00Z', 3, 'OPEN'),
  o(8, 'NVDA', 'BUY', '2026-12-02T14:48:00Z', 5000000, 'REJECTED', null, 'INSUFFICIENT_CASH'), o(7, 'SPY', 'SELL', '2026-11-27T14:29:00Z', 2, 'FILLED', 719.02),
  o(6, 'NVDA', 'SELL', '2026-11-24T14:12:00Z', 10, 'FILLED', 186.27), o(5, 'NVDA', 'BUY', '2026-11-19T13:40:00Z', 200000, 'FILLED', 187.08),
  o(4, 'SPY', 'BUY', '2026-11-16T14:05:00Z', 500000, 'FILLED', 715.62), o(3, 'AAPL', 'BUY', '2026-11-11T14:20:00Z', 300000, 'FILLED', 347.05), o(2, 'NVDA', 'BUY', '2026-11-09T14:11:00Z', 500000, 'FILLED', 182.66),
  o(1, 'QQQ', 'BUY', '2026-11-04T14:02:00Z', 400000, 'FILLED', 655.42)]
const TOO_LATE = 'seed-9'
const placedAt = new Map<string, number>()
let emptied = false

function settle(price: (s: string) => number | null, halted: (s: string) => boolean) {
  if (!account) return
  for (const x of orders) {
    const at = placedAt.get(x.clientOrderId), p = price(x.symbol)
    if (x.status !== 'OPEN' || !at || Date.now() - at < 8000 || p == null || halted(x.symbol)) continue
    const h = account.held[x.symbol] ?? { quantity: 0, cost: 0 }
    if (x.side === 'BUY') {
      const quantity = floor6(x.amountCents! / 100 / p), cost = Math.round(quantity * p * 100)
      account.reserved -= x.amountCents!; account.cash += x.amountCents! - cost
      account.held[x.symbol] = { quantity: round6(h.quantity + quantity), cost: h.cost + cost }; x.fillQuantity = quantity; x.fillCents = cost
    } else {
      const got = Math.floor(x.quantity! * p * 100), cost = Math.round(h.cost * x.quantity! / h.quantity), left = round6(h.quantity - x.quantity!)
      account.cash += got; account.realized += got - cost; x.fillQuantity = x.quantity; x.fillCents = got
      if (left > 0) account.held[x.symbol] = { quantity: left, cost: h.cost - cost }; else delete account.held[x.symbol]
    }
    x.status = 'FILLED'; x.fillPrice = p; x.fillBarAt = ELIGIBLE; x.closedAt = ELIGIBLE
  }
}
const reservedOf = (symbol: string) => round6(orders.filter(x => x.status === 'OPEN' && x.side === 'SELL' && x.symbol === symbol).reduce((n, x) => n + x.quantity!, 0))

// 그날 시가에서 종가로 가는 고정 난수 경로를 1분봉으로 만든다
function session(seed: number, start: number, from: number, to: number, lo: number, hi: number, count: number): MinuteBar[] {
  let x = seed || 1, y = 0; const raw = [0]
  for (let i = 0; i < count; i++) { x = x * 48271 % 2147483647; y = y * .985 + (x / 2147483647 - .5); raw.push(y) }
  const at = raw.map((v, i) => { const k = i / count; return Math.min(hi, Math.max(lo, from + (to - from) * k + (v - raw[count] * k) * (hi - lo) / 9)) })
  return at.slice(1).map((close, i) => { const open = at[i], wick = (hi - lo) * .012 * (1 + raw[i + 1] % 1), edge = i / 390 - .5, r = (n: number) => Math.round(n * 100) / 100
    return { barAt: new Date(start + i * 6e4).toISOString(), open: r(open), high: r(Math.max(open, close) + Math.abs(wick)), low: r(Math.min(open, close) - Math.abs(wick)), close: r(close), volume: Math.round((9e3 + 7e4 * edge * edge) * (1 + (x + i * 7919) % 97 / 60)) } })
}

// items: 종목 찾기 고정 응답. 차트가 없는 종목은 그 종가를 일봉 종가 시세로 쓰고 분봉은 비운다
export function trading(state: string, method: string, path: string, query: URLSearchParams, body: unknown, items: ScreenerItem[], charts: Record<string, Chart>): unknown {
  const fail = (status: number, code: string, message: string): never => { throw new ApiError(status, code, message) }
  const listed = (s: string) => charts[s] != null || items.some(i => i.symbol === s)
  const price = (s: string) => charts[s] ? Math.round(charts[s].bars.at(-1)!.close * (1 + (hash(s) % 240 - 100) / 1e4) * 100) / 100 : items.find(i => i.symbol === s)?.close ?? null
  const halted = (s: string) => state === 'halted' && s === 'NVDA'
  if (state === 'new' && !emptied) { emptied = true; account = null; orders = [] }
  settle(price, halted)
  const [, , , kind, id, sub] = path.split('/')
  if (kind === 'quotes') {
    const symbol = decodeURIComponent(id).toUpperCase(), chart = charts[symbol], now = price(symbol)
    if (sub === 'bars') {
      const days = query.get('days') === '5' ? 5 : 1
      if (!chart || now == null) return { symbol, days, bars: [] } satisfies MinuteBars
      const last = chart.bars.at(-1)!, open = last.close + (now - last.close) * .3, swing = last.close * .006
      const past = days === 5 ? chart.bars.slice(-4) : []
      return { symbol, days, bars: [...past.flatMap((b, i) => session(hash(symbol) + i + 1, Date.parse(b.time + 'T14:30:00Z'), b.open, b.close, b.low, b.high, 390)),
        ...session(hash(symbol), Date.parse('2026-12-02T14:30:00Z'), open, now, Math.min(open, now) - swing, Math.max(open, now) + swing, 207)] } satisfies MinuteBars
    }
    return { symbol, delayedPrice: now, barAt: chart ? '2026-12-02T17:56:00Z' : null, priceSource: chart ? 'MINUTE_BAR' : now == null ? 'NONE' : 'DAILY_CLOSE',
      halted: halted(symbol), estimatedFillBarAt: ELIGIBLE, estimatedConfirmAt: '2026-12-02T18:30:00Z' } satisfies Quote
  }
  if (kind === 'account' && method === 'POST') {
    if (account) return fail(409, 'T001', '이미 모의투자 계좌가 있습니다.')
    account = { cash: (body as { initialCashCents: number }).initialCashCents, reserved: 0, realized: 0, held: {} }
  }
  if (!account) return fail(404, 'T002', '모의투자 계좌가 없습니다.')
  const positions: Position[] = Object.entries(account.held).map(([symbol, h]) => {
    const base = { symbol, quantity: h.quantity, reservedQuantity: reservedOf(symbol), remainingCostCents: h.cost, avgCostPrice: h.cost / 100 / h.quantity }
    if (halted(symbol)) return { ...base, currentPrice: null, marketValueCents: null, unrealizedPnlCents: null, returnRate: null, halted: true }
    const marketValueCents = Math.round(h.quantity * price(symbol)! * 100), gain = marketValueCents - h.cost
    return { ...base, currentPrice: price(symbol), marketValueCents, unrealizedPnlCents: gain, returnRate: gain / h.cost, halted: false }
  })
  const cost = positions.reduce((n, p) => n + p.remainingCostCents, 0)
  const value = positions.some(p => p.halted) ? null : positions.reduce((n, p) => n + p.marketValueCents!, 0)
  if (kind === 'account') return { cashAvailableCents: account.cash, cashReservedCents: account.reserved, createdAt: '2026-11-04T13:50:00Z', positions, totalCostCents: cost,
    totalMarketValueCents: value, totalUnrealizedPnlCents: value == null ? null : value - cost, totalEquityCents: value == null ? null : account.cash + account.reserved + value } satisfies Account
  if (kind === 'signal-report') {
    const buys = orders.filter(x => x.side === 'BUY' && x.status === 'FILLED'), bought = buys.reduce((n, x) => n + x.fillCents!, 0)
    const unrealized = positions.reduce((n, p) => n + (p.unrealizedPnlCents ?? 0), 0), total = account.realized + unrealized
    return { summary: { buyOrderCount: buys.length, totalCostCents: bought, realizedPnlCents: account.realized, unrealizedPnlCents: unrealized, totalPnlCents: total,
      returnRate: bought ? total / bought : null, sellOrderCount: orders.filter(x => x.side === 'SELL' && x.status === 'FILLED').length } } satisfies SignalReport
  }
  if (method === 'GET') return orders.map(x => ({ ...x }))
  if (method === 'DELETE') {
    const x = orders.find(v => v.clientOrderId === id)
    if (!x) return fail(404, 'T003', '주문을 찾을 수 없습니다.')
    if (x.status !== 'OPEN') return fail(409, 'T006', '대기 중인 주문만 취소할 수 있습니다.')
    if (id === TOO_LATE) return fail(409, 'T007', '취소 가능 시각이 지났습니다.')
    x.status = 'CANCELLED'; x.closedAt = NOW
    if (x.side === 'BUY') { account.cash += x.amountCents!; account.reserved -= x.amountCents! }
    return { ...x }
  }
  const r = body as OrderRequest, same = orders.find(x => x.clientOrderId === r.clientOrderId)
  if (same) return { ...same }
  const buy = r.side === 'BUY', held = account.held[r.symbol]
  if (buy && !listed(r.symbol)) return fail(400, 'T008', '거래할 수 없는 종목입니다.')
  const reason = buy ? r.amountCents! > account.cash ? 'INSUFFICIENT_CASH' as const : null : r.quantity! > (held ? round6(held.quantity - reservedOf(r.symbol)) : 0) ? 'INSUFFICIENT_POSITION' as const : null
  const x: Order = { ...o(orders.length + 1, r.symbol, r.side, NOW, buy ? r.amountCents! : r.quantity!, reason ? 'REJECTED' : 'OPEN', null, reason), clientOrderId: r.clientOrderId }
  orders = [x, ...orders]
  if (!reason) { placedAt.set(x.clientOrderId, Date.now()); if (buy) { account.cash -= r.amountCents!; account.reserved += r.amountCents! } }
  if (r.amountCents === 99900) return fail(503, 'T009', '주문 접수 시간이 초과됐습니다. 같은 주문 ID로 다시 시도해 주세요.')
  return { ...x }
}
