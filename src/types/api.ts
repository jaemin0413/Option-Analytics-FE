// OA API 계약 타입. 정본은 docs/ta-redesign/API.md, 예시 검사는 api.examples.ts.
// 응답은 모두 { data: T }로 감싸서 온다. 아래 타입은 data 안쪽이다.
// 세션은 YYYY-MM-DD, 시각은 ISO-8601(오프셋 포함). 값이 없으면 키를 빼지 않고 null.

// 범주·지표 id는 mockup/src/mock/ta/rules.ts와 같다(jsonb 키도 같다).
export type CategoryId = 'trend' | 'momentum' | 'volatility' | 'volume' | 'levels' | 'positioning' | 'options' | 'market'
export type IndicatorId =
  | 'ma' | 'macd' | 'adx' | 'donchian' | 'ichimoku'
  | 'rsi' | 'stochastic' | 'roc'
  | 'bollinger' | 'squeeze' | 'atr' | 'rv'
  | 'obv' | 'vr' | 'cmf' | 'relativeVolume' | 'vwap' | 'mfi'
  | 'highlow' | 'swing'
  | 'maxpain' | 'walls'
  | 'pcr' | 'iv'
  | 'sentiment' | 'breadth'
export type GradeId = 'STRONG_UP' | 'UP' | 'NEUTRAL' | 'DOWN' | 'STRONG_DOWN' | 'REFERENCE'
export type Group = 'INDEX_ETF' | 'SECTOR_ETF' | 'OTHER_ETF' | 'STOCK'
export type EventType = 'FOMC' | 'CPI' | 'JOBS' | 'EARNINGS'
export type Vote = -1 | -0.5 | 0 | 0.5 | 1

export type Publication = {
  publicationId: number
  baseSession: string
  // 발표 달력에 다음 거래일이 없으면 null
  targetSession: string | null
  targetSession5: string | null
  publishedAt: string | null
  nextPublishAt: string | null
  modelVersion: string
}
export type CategoryValue = { id: CategoryId; value: number | null }
export type Judged = { grade: GradeId; score: number; categories: CategoryValue[] }
// TA 점수 행 한 줄. 판단 기록의 그때 앱 판단도 이 행을 읽는다.
export type Score = Judged & {
  raw: number
  factor: number
  valid: number
  up: number
  neutral: number
  down: number
  split: boolean
  calibration: string
  events: EventType[]
}
export type Summary = Score & { symbol: string; name: string | null; group: Group; close: number | null }
export type Indicator = { id: IndicatorId; value: number | null; extra: number | null; vote: Vote | null; displayOnly: boolean }

// GET /api/dashboard
export type Result = {
  horizon: 1 | 5
  baseSession: string
  targetSession: string
  grade: GradeId
  score: number
  actualReturn: number
  outcome: 'HIT' | 'MISS' | 'NEUTRAL' | 'REFERENCE'
}
export type GradeChange = { symbol: string; name: string | null; group: Group; prior: Judged; current: Judged }
export type Sentiment = { value: number; date: string; rating: 'EXTREME_FEAR' | 'FEAR' | 'NEUTRAL' | 'GREED' | 'EXTREME_GREED' }
export type Breadth = { value: number; above: number; available: number; date: string }
export type EventItem = { date: string; type: EventType; symbol: string | null; title: string | null }
export type RiskStage = 0 | 1 | 2 | 3
export type RiskId = 'vix' | 'term' | 'vvix' | 'hyLevel' | 'hyChange'
export type RiskReferenceId = 'ccc' | 'ig' | 'skew' | 'vix9d' | 't10y3m' | 't10y2y' | 'nfci' | 'stlfsi' | 'dollar' | 'pcr'
export type RiskGroupValue = { score: number; stage: RiskStage }
export type Risk = {
  date: string
  version: string
  stage: RiskStage | null
  score: number | null
  groups: { volatility: RiskGroupValue | null; credit: RiskGroupValue | null }
  indicators: { id: RiskId; value: number | null; stage: RiskStage | null; date: string | null }[]
  reference: { id: RiskReferenceId; value: number | null; date: string | null }[]
}
export type Dashboard = {
  publication: Publication
  indices: Summary[]
  sectors: Summary[]
  changes: GradeChange[]
  // 등급 변화를 비교한 발표의 기준일. 비교할 발표가 없으면 null
  changesSince: string | null
  results: Result[]
  sentiment: Sentiment | null
  breadth: Breadth | null
  events: EventItem[]
  risk: Risk
}

// GET /api/tickers/{symbol}
export type Strike = { strike: number; put: number; call: number }
export type Options = {
  put: number | null
  pain: number | null
  call: number | null
  gex: number | null
  pcr: number | null
  pcrRank: number | null
  oiPcr: number | null
  iv: number | null
  ivRank: number | null
  skew: number | null
  term: number | null
  low: number | null
  high: number | null
  sigma: number | null
  // put·pain·call·gex·strikes를 낸 만기. MONTHLY는 이번 주 만기가 없어 월물로 채운 참고값(점수 미반영, sigma·low·high null). 이전 응답에는 키가 없다
  expiryType?: 'WEEKLY' | 'MONTHLY' | null
  // strikes를 센 만기 하나
  strikesExpiry: string | null
  // 현재가 ±2σ 안의 행사가. 풋 벽·콜 벽·맥스페인 행사가는 범위 밖이어도 늘 들어 있다.
  strikes: Strike[]
}
export type TickerDetail = { publication: Publication; analysis: Summary; indicators: Indicator[]; options: Options | null }

// GET /api/tickers/{symbol}/chart
export type Bar = { time: string; open: number; high: number; low: number; close: number; volume: number | null }
export type Series = (number | null)[]
// 봉에서 다시 계산한 선. 키는 목업 calculate() 결과와 같고 volumeMa만 더했다.
export type ChartLines = {
  ma20: Series; ma50: Series; ma200: Series
  macd: { line: Series; signal: Series; histogram: Series }
  adx: Series; plus: Series; minus: Series
  donHigh: Series; donLow: Series
  tenkan: Series; kijun: Series; spanA: Series; spanB: Series
  rsi: Series; stochK: Series; stochD: Series; roc: Series
  bbUpper: Series; bbLower: Series; bbWidth: Series; bbPercent: Series
  atr: Series; rv: Series
  obv: Series; obvMa: Series; vr: Series; cmf: Series
  relativeVolume: Series; volumeMa: Series; vwap: Series; mfi: Series
  high52: Series; low52: Series; support: Series; resistance: Series
}
// 발표 때 저장한 값. 봉과 같은 날짜 순서다.
// source는 그날 값을 읽은 발표의 종류. 같은 날 둘 다 있으면 LIVE, 둘 다 없으면 null.
export type ChartStored = {
  source: ('LIVE' | 'BACKTEST' | null)[]
  grade: (GradeId | null)[]
  score: Series
  pcrRank: Series
  ivRank: Series
  sentiment: Series
  breadth: Series
}
export type Chart = {
  bars: Bar[]
  lines: ChartLines
  ichimokuFuture: { time: string; a: number | null; b: number | null }[]
  stored: ChartStored
}

// GET /api/hit-rates. null은 쿼리에서 뺀 것(전체).
export type VerifyScope = {
  horizon: 1 | 5 | 20
  mode: 'LIVE' | 'BACKTEST'
  group: Group | null
  event: 'EXCLUDED' | 'ONLY' | null
  valid: 6 | 7 | 8 | null
  state: 'SPLIT' | 'ALIGNED' | null
}
export type ExperimentId = 'sentiment' | 'skew' | 'termContrarian' | 'termMomentum'
export type DirectionStat = { count: number; hits: number; rate: number | null }
export type GradeStat = { id: Exclude<GradeId, 'REFERENCE'>; count: number; hits: number | null; rate: number | null; value: number | null }
export type StatRow = {
  id: CategoryId | IndicatorId | ExperimentId
  count: number
  rate: number | null
  baseline: number | null
  ic: number | null
  unavailable: boolean
  displayOnly: boolean
}
export type ExperimentRow = StatRow & { spyValue: number | null }
export type RangeStat = { since: string | null; until: string | null; count: number; rate: number | null; rvRate: number | null; width: number | null; rvWidth: number | null }
export type DistanceStat = {
  since: string | null
  until: string | null
  count: number
  distance: number | null
  closeDistance: number | null
  strikeCount: number
  strikeDistance: number | null
}
export type HitRates = {
  asOf: string | null
  since: string | null
  until: string | null
  calibration: string
  tradingDays: number
  verdict: 'PENDING' | 'EARLY' | 'SIMILAR' | 'HIGHER' | 'LOWER'
  all: number
  scored: number
  hits: number
  neutral: number
  reference: number
  rate: number | null
  baseline: number | null
  prior: number | null
  trend: number | null
  ic: number | null
  rawIc: number | null
  directions: { up: DirectionStat; down: DirectionStat }
  grades: GradeStat[]
  gradeVerdict: 'EMPTY' | 'EARLY' | 'SIMILAR' | 'HIGHER' | 'LOWER'
  quintiles: { count: number; value: number | null }[]
  categories: StatRow[]
  indicators: StatRow[]
  experiments: ExperimentRow[]
  ranges: { day: RangeStat; week: RangeStat }
  maxPain: DistanceStat | null
}

// GET·PUT /api/journals (로그인)
export type Direction = 'UP' | 'DOWN' | 'HOLD'
export type AppJudgment = Score & { publicationId: number; baseSession: string; modelVersion: string }
export type JournalEntry = {
  symbol: string
  targetSession: string
  targetSession5: string | null
  direction: Direction
  direction5: Direction
  memo: string | null
  actualReturn: number | null
  actualReturn5: number | null
  hit: boolean | null
  hit5: boolean | null
  appJudgment: AppJudgment | null
}
// 기록할 수 있는 세션이 없으면 targetSession이 null
export type Journals = { targetSession: string | null; targetSession5: string | null; closedSession: string | null; entries: JournalEntry[] }
export type JournalRequest = { symbol: string; targetSession: string; direction: Direction; direction5: Direction; memo: string | null }

// GET /api/tickers?q=
export type TickerItem = { symbol: string; name: string | null; group: Group }

// GET /api/tickers/screener. 마지막 공개 발표의 전체 종목, 점수 높은 순
export type ScreenerItem = {
  symbol: string
  name: string | null
  group: Group
  grade: GradeId
  score: number
  split: boolean
  close: number | null
  // 퍼센트. 직전 거래일 봉이 없으면 null
  changePercent: number | null
  // 최근 최대 20거래일 수정 종가, 오래된 날부터. 분할 뒤에는 close와 단위가 다를 수 있다
  recentCloses: number[]
  categories: CategoryValue[]
  // 직전 공개 발표의 판단
  prior: Judged | null
}
export type Screener = { publication: Publication; changesSince: string | null; items: ScreenerItem[] }

// /api/trading (로그인). 금액은 센트 정수, 수익률은 비율(0.01 = 1%)
export type Position = {
  symbol: string
  quantity: number
  reservedQuantity: number
  remainingCostCents: number
  avgCostPrice: number | null
  // 시세가 없거나 분할 의심으로 멈춘 종목은 아래 넷이 null
  currentPrice: number | null
  marketValueCents: number | null
  unrealizedPnlCents: number | null
  returnRate: number | null
  halted: boolean
}
export type Account = {
  cashAvailableCents: number
  cashReservedCents: number
  createdAt: string
  positions: Position[]
  totalCostCents: number
  // 평가할 수 없는 보유 종목이 하나라도 있으면 아래 셋이 null
  totalMarketValueCents: number | null
  totalUnrealizedPnlCents: number | null
  totalEquityCents: number | null
}
export type OrderSide = 'BUY' | 'SELL'
// 매수는 amountCents만, 매도는 quantity만 보낸다
export type OrderRequest = { clientOrderId: string; symbol: string; side: OrderSide; amountCents?: number; quantity?: number }
export type OrderStatus = 'OPEN' | 'FILLED' | 'CANCELLED' | 'REJECTED' | 'EXPIRED'
export type RejectReason = 'INSUFFICIENT_CASH' | 'INSUFFICIENT_POSITION' | 'ZERO_FILL'
export type Order = {
  orderId: number
  clientOrderId: string
  symbol: string
  side: OrderSide
  amountCents: number | null
  quantity: number | null
  status: OrderStatus
  rejectReason: RejectReason | null
  acceptedAt: string
  eligibleFrom: string
  closedAt: string | null
  fillBarAt: string | null
  fillPrice: number | null
  fillQuantity: number | null
  fillCents: number | null
}
export type Quote = {
  symbol: string
  delayedPrice: number | null
  // 일봉 종가로 대신한 값이면 null
  barAt: string | null
  priceSource: 'MINUTE_BAR' | 'DAILY_CLOSE' | 'NONE'
  halted: boolean
  estimatedFillBarAt: string | null
  estimatedConfirmAt: string | null
}
export type MinuteBar = { barAt: string; open: number; high: number; low: number; close: number; volume: number }
export type MinuteBars = { symbol: string; days: number; bars: MinuteBar[] }
// 응답에는 신호별 groups도 오지만 화면에서 안 쓴다
export type SignalReport = { summary: {
  buyOrderCount: number
  totalCostCents: number
  realizedPnlCents: number
  unrealizedPnlCents: number
  totalPnlCents: number
  returnRate: number | null
  sellOrderCount: number
} }

// 실패 응답 본문 전체. detail은 없으면 키가 빠진다(지금 ApiResponse의 NON_NULL).
export type ErrorBody = { error: { code: string; message: string; detail?: Record<string, unknown> } }
