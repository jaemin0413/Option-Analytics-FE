// API.md 예시와 같은 값. tsc가 이 파일을 통과하면 예시가 api.ts 타입에 맞는다는 뜻이다.
import type {
  Account, AppJudgment, Chart, Dashboard, ErrorBody, HitRates, JournalEntry, JournalRequest, Journals,
  Order, OrderRequest, Publication, Quote, Score, Screener, Summary, TickerDetail, TickerItem,
} from './api'

const publication = {
  publicationId: 412,
  baseSession: '2026-12-01',
  targetSession: '2026-12-02',
  targetSession5: '2026-12-08',
  publishedAt: '2026-12-02T12:00:03Z',
  nextPublishAt: '2026-12-03T12:00:00Z',
  modelVersion: 'composite-v1',
} satisfies Publication

const spyScore = {
  grade: 'UP',
  score: 7.67,
  raw: 9.58,
  factor: 0.8,
  valid: 8,
  up: 3,
  neutral: 4,
  down: 1,
  split: false,
  calibration: 'calib-v1',
  events: ['JOBS'],
  categories: [
    { id: 'trend', value: 0.6 },
    { id: 'momentum', value: 0.1667 },
    { id: 'volatility', value: 0 },
    { id: 'volume', value: 0.25 },
    { id: 'levels', value: 0 },
    { id: 'positioning', value: -0.25 },
    { id: 'options', value: 0 },
    { id: 'market', value: 0 },
  ],
} satisfies Score

const spy = { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust', group: 'INDEX_ETF', close: 732.92, ...spyScore } satisfies Summary

export const dashboardExample = {
  publication,
  indices: [
    spy,
    {
      symbol: 'QQQ', name: 'Invesco QQQ Trust', group: 'INDEX_ETF', close: 658.15,
      grade: 'NEUTRAL', score: -2, raw: -2.5, factor: 0.8, valid: 8, up: 2, neutral: 5, down: 1, split: false,
      calibration: 'calib-v1', events: ['JOBS'],
      categories: [
        { id: 'trend', value: 0.2 }, { id: 'momentum', value: 0 }, { id: 'volatility', value: 0 }, { id: 'volume', value: 0.1 },
        { id: 'levels', value: 0 }, { id: 'positioning', value: 0 }, { id: 'options', value: -0.5 }, { id: 'market', value: 0 },
      ],
    },
  ],
  sectors: [
    {
      symbol: 'XLK', name: 'Technology Select Sector SPDR Fund', group: 'SECTOR_ETF', close: 144.86,
      grade: 'UP', score: 18.83, raw: 23.54, factor: 0.8, valid: 8, up: 4, neutral: 3, down: 1, split: false,
      calibration: 'calib-v1', events: ['JOBS'],
      categories: [
        { id: 'trend', value: 1 }, { id: 'momentum', value: 0.3333 }, { id: 'volatility', value: 0 }, { id: 'volume', value: 0.3 },
        { id: 'levels', value: 0.5 }, { id: 'positioning', value: -0.25 }, { id: 'options', value: 0 }, { id: 'market', value: 0 },
      ],
    },
    {
      symbol: 'XLRE', name: 'Real Estate Select Sector SPDR Fund', group: 'SECTOR_ETF', close: 41.34,
      grade: 'DOWN', score: -9.52, raw: -11.9, factor: 0.8, valid: 7, up: 1, neutral: 2, down: 4, split: false,
      calibration: 'calib-v1', events: ['JOBS'],
      categories: [
        { id: 'trend', value: -0.4 }, { id: 'momentum', value: -0.3333 }, { id: 'volatility', value: 0 }, { id: 'volume', value: -0.1 },
        { id: 'levels', value: -0.5 }, { id: 'positioning', value: null }, { id: 'options', value: 0.5 }, { id: 'market', value: 0 },
      ],
    },
  ],
  changes: [
    {
      symbol: 'AAPL', name: 'Apple Inc.', group: 'STOCK',
      prior: {
        grade: 'NEUTRAL', score: 0.5,
        categories: [
          { id: 'trend', value: 0.2 }, { id: 'momentum', value: 0 }, { id: 'volatility', value: 0 }, { id: 'volume', value: 0.1 },
          { id: 'levels', value: 0 }, { id: 'positioning', value: 0.25 }, { id: 'options', value: -0.5 }, { id: 'market', value: 0 },
        ],
      },
      current: {
        grade: 'UP', score: 6.17,
        categories: [
          { id: 'trend', value: 0.4 }, { id: 'momentum', value: 0.1667 }, { id: 'volatility', value: 0 }, { id: 'volume', value: 0.3 },
          { id: 'levels', value: 0 }, { id: 'positioning', value: 0.25 }, { id: 'options', value: -0.5 }, { id: 'market', value: 0 },
        ],
      },
    },
  ],
  changesSince: '2026-11-30',
  results: [
    { horizon: 1, baseSession: '2026-11-30', targetSession: '2026-12-01', grade: 'UP', score: 7.9, actualReturn: 0.39, outcome: 'HIT' },
    { horizon: 5, baseSession: '2026-11-23', targetSession: '2026-12-01', grade: 'NEUTRAL', score: 2.31, actualReturn: 1.12, outcome: 'NEUTRAL' },
  ],
  sentiment: { value: 34.86, date: '2026-12-01', rating: 'FEAR' },
  breadth: { value: 54.2, above: 271, available: 500, date: '2026-12-01' },
  events: [{ date: '2026-12-04', type: 'JOBS', symbol: null, title: 'Employment Situation' }],
  risk: {
    date: '2026-12-01',
    version: 'risk-v1',
    stage: 1,
    score: 0.83,
    groups: { volatility: { score: 0.67, stage: 0 }, credit: { score: 1, stage: 1 } },
    indicators: [
      { id: 'vix', value: 19.26, stage: 1, date: '2026-12-01' },
      { id: 'term', value: 0.927, stage: 1, date: '2026-12-01' },
      { id: 'vvix', value: 89.93, stage: 0, date: '2026-12-01' },
      { id: 'hyLevel', value: 351, stage: 1, date: '2026-12-01' },
      { id: 'hyChange', value: 11, stage: 1, date: '2026-12-01' },
    ],
    reference: [
      { id: 'ccc', value: 1353, date: '2026-12-01' },
      { id: 'ig', value: 95, date: '2026-12-01' },
      { id: 'skew', value: 152.6, date: '2026-12-01' },
      { id: 'vix9d', value: 1.008, date: '2026-12-01' },
      { id: 't10y3m', value: 0.74, date: '2026-12-01' },
      { id: 't10y2y', value: 0.22, date: '2026-12-01' },
      { id: 'nfci', value: -0.41, date: '2026-11-27' },
      { id: 'stlfsi', value: -0.14, date: '2026-11-27' },
      { id: 'dollar', value: 124, date: '2026-11-27' },
      { id: 'pcr', value: 0.88, date: '2026-12-01' },
    ],
  },
} satisfies Dashboard

export const tickerExample = {
  publication,
  analysis: spy,
  indicators: [
    { id: 'ma', value: 728.41, extra: 671.2, vote: 1, displayOnly: false },
    { id: 'macd', value: 3.58, extra: 3.4, vote: 1, displayOnly: false },
    { id: 'adx', value: 18.6, extra: null, vote: 0, displayOnly: false },
    { id: 'donchian', value: 741.1, extra: 718.32, vote: 0, displayOnly: false },
    { id: 'ichimoku', value: 721.55, extra: 705.8, vote: 1, displayOnly: false },
    { id: 'rsi', value: 56.2, extra: null, vote: 0, displayOnly: false },
    { id: 'stochastic', value: 71.4, extra: 66, vote: 0, displayOnly: false },
    { id: 'roc', value: 1.84, extra: null, vote: 0.5, displayOnly: false },
    { id: 'bollinger', value: 0.62, extra: null, vote: 0, displayOnly: false },
    { id: 'squeeze', value: 0.0516, extra: 0.0398, vote: 0, displayOnly: false },
    { id: 'atr', value: 7.85, extra: null, vote: null, displayOnly: true },
    { id: 'rv', value: 11.9, extra: null, vote: null, displayOnly: true },
    { id: 'obv', value: 1820000000, extra: null, vote: 0.5, displayOnly: false },
    { id: 'vr', value: 142, extra: null, vote: 0, displayOnly: false },
    { id: 'cmf', value: 0.071, extra: null, vote: 0.5, displayOnly: false },
    { id: 'relativeVolume', value: 0.86, extra: null, vote: 0, displayOnly: false },
    { id: 'vwap', value: 729.6, extra: null, vote: 0.5, displayOnly: false },
    { id: 'mfi', value: 61.3, extra: null, vote: 0, displayOnly: false },
    { id: 'highlow', value: 748.2, extra: 580.1, vote: 0, displayOnly: false },
    { id: 'swing', value: 724.1, extra: 741.1, vote: 0, displayOnly: false },
    { id: 'maxpain', value: 720, extra: null, vote: -0.5, displayOnly: false },
    { id: 'walls', value: 720, extra: 740, vote: 0, displayOnly: false },
    { id: 'pcr', value: 52, extra: null, vote: 0, displayOnly: false },
    { id: 'iv', value: 34, extra: null, vote: null, displayOnly: true },
    { id: 'sentiment', value: 34.86, extra: null, vote: 0, displayOnly: false },
    { id: 'breadth', value: 54.2, extra: null, vote: 0, displayOnly: false },
  ],
  options: {
    put: 720,
    pain: 720,
    call: 740,
    gex: 1610000000,
    pcr: 0.93,
    pcrRank: 52,
    oiPcr: 1.55,
    iv: 18.8,
    ivRank: 34,
    skew: 3.8,
    term: 0.94,
    low: 713.86,
    high: 751.98,
    sigma: 19.06,
    expiryType: 'WEEKLY',
    strikesExpiry: '2026-12-04',
    strikes: [
      { strike: 740, put: 2610, call: 19840 },
      { strike: 730, put: 6930, call: 8810 },
      { strike: 720, put: 21420, call: 3920 },
      { strike: 715, put: 9800, call: 2150 },
    ],
  },
} satisfies TickerDetail

export const chartExample = {
  bars: [
    { time: '2026-11-27', open: 726.1, high: 729.84, low: 724.02, close: 728.75, volume: 28410000 },
    { time: '2026-11-30', open: 729.2, high: 733.15, low: 727.4, close: 730.05, volume: 52880000 },
    { time: '2026-12-01', open: 731, high: 735.62, low: 729.11, close: 732.92, volume: 61240000 },
  ],
  lines: {
    ma20: [726.9, 727.62, 728.41], ma50: [712.3, 712.95, 713.6], ma200: [670.5, 670.85, 671.2],
    macd: { line: [3.02, 3.31, 3.58], signal: [3.29, 3.31, 3.4], histogram: [-0.27, 0, 0.18] },
    adx: [19.4, 19, 18.6], plus: [24.1, 25.3, 26.8], minus: [19.7, 18.9, 17.5],
    donHigh: [741.1, 741.1, 741.1], donLow: [716.4, 717.85, 718.32],
    tenkan: [727.6, 729.3, 730.1], kijun: [722.9, 723.4, 724], spanA: [719.8, 720.9, 721.55], spanB: [705.8, 705.8, 705.8],
    rsi: [51.8, 53.9, 56.2], stochK: [58.2, 64.9, 71.4], stochD: [55.7, 61.1, 66], roc: [0.97, 1.22, 1.84],
    bbUpper: [745.1, 746, 747.2], bbLower: [708.7, 709.24, 709.62], bbWidth: [0.0501, 0.0507, 0.0516], bbPercent: [0.55, 0.57, 0.62],
    atr: [8.12, 7.98, 7.85], rv: [12.6, 12.2, 11.9],
    obv: [1705880000, 1758760000, 1820000000], obvMa: [1690000000, 1696500000, 1703800000], vr: [131, 137, 142], cmf: [0.052, 0.063, 0.071],
    relativeVolume: [0.4, 0.74, 0.86], volumeMa: [71900000, 71500000, 71210000], vwap: [728.3, 728.95, 729.6], mfi: [57.9, 59.6, 61.3],
    high52: [748.2, 748.2, 748.2], low52: [578.4, 579.3, 580.1], support: [722.6, 724.1, 724.1], resistance: [741.1, 741.1, 741.1],
  },
  ichimokuFuture: [
    { time: '2026-12-02', a: 722.3, b: 705.8 },
    { time: '2026-12-03', a: 722.9, b: 706.4 },
  ],
  stored: {
    source: ['BACKTEST', 'LIVE', 'LIVE'],
    grade: ['NEUTRAL', 'UP', 'UP'],
    score: [4.2, 7.9, 7.67],
    pcrRank: [61, 55, 52],
    ivRank: [null, 36, 34],
    sentiment: [29.46, 30.03, 34.86],
    breadth: [49.8, 51.6, 54.2],
  },
} satisfies Chart

export const hitRatesExample = {
  asOf: '2026-12-01',
  since: '2026-10-27',
  until: '2026-11-23',
  calibration: 'calib-v1',
  tradingDays: 20,
  verdict: 'SIMILAR',
  all: 10600,
  scored: 6080,
  hits: 3250,
  neutral: 4100,
  reference: 420,
  rate: 53.45,
  baseline: 52.9,
  prior: 50.4,
  trend: 51.8,
  ic: 0.031,
  rawIc: 0.029,
  directions: {
    up: { count: 3530, hits: 1950, rate: 55.24 },
    down: { count: 2550, hits: 1300, rate: 50.98 },
  },
  grades: [
    { id: 'STRONG_DOWN', count: 310, hits: 160, rate: 51.61, value: -0.21 },
    { id: 'DOWN', count: 2240, hits: 1140, rate: 50.89, value: 0.05 },
    { id: 'NEUTRAL', count: 4100, hits: null, rate: null, value: 0.31 },
    { id: 'UP', count: 3060, hits: 1660, rate: 54.25, value: 0.48 },
    { id: 'STRONG_UP', count: 470, hits: 290, rate: 61.7, value: 0.92 },
  ],
  gradeVerdict: 'HIGHER',
  quintiles: [
    { count: 2036, value: -0.18 },
    { count: 2036, value: 0.12 },
    { count: 2036, value: 0.27 },
    { count: 2036, value: 0.41 },
    { count: 2036, value: 0.66 },
  ],
  categories: [
    { id: 'trend', count: 5210, rate: 54.1, baseline: 52.7, ic: 0.024, unavailable: false, displayOnly: false },
    { id: 'momentum', count: 3980, rate: 51.2, baseline: 53, ic: 0.008, unavailable: false, displayOnly: false },
    { id: 'volatility', count: 1240, rate: 49.6, baseline: 52.4, ic: -0.006, unavailable: false, displayOnly: false },
    { id: 'volume', count: 5530, rate: 52.3, baseline: 52.8, ic: 0.012, unavailable: false, displayOnly: false },
    { id: 'levels', count: 1870, rate: 53.8, baseline: 52.1, ic: 0.015, unavailable: false, displayOnly: false },
    { id: 'positioning', count: 2310, rate: 55, baseline: 53.3, ic: 0.027, unavailable: false, displayOnly: false },
    { id: 'options', count: 1650, rate: 50.7, baseline: 52.6, ic: 0.004, unavailable: false, displayOnly: false },
    { id: 'market', count: 4020, rate: 52, baseline: 52.9, ic: null, unavailable: false, displayOnly: false },
  ],
  indicators: [
    { id: 'ma', count: 4870, rate: 54.6, baseline: 52.6, ic: 0.021, unavailable: false, displayOnly: false },
    { id: 'atr', count: 0, rate: null, baseline: null, ic: null, unavailable: false, displayOnly: true },
    { id: 'walls', count: 960, rate: 56.2, baseline: 53.5, ic: 0.019, unavailable: false, displayOnly: false },
  ],
  experiments: [
    { id: 'sentiment', count: 3120, rate: 51.4, baseline: 52.9, ic: null, unavailable: false, displayOnly: false, spyValue: 34.86 },
    { id: 'skew', count: 410, rate: 52.7, baseline: 53.1, ic: 0.006, unavailable: false, displayOnly: false, spyValue: 3.8 },
    { id: 'termContrarian', count: 85, rate: 55.3, baseline: 51.8, ic: null, unavailable: false, displayOnly: false, spyValue: 0.94 },
    { id: 'termMomentum', count: 85, rate: 44.7, baseline: 51.8, ic: null, unavailable: false, displayOnly: false, spyValue: 0.94 },
  ],
  ranges: {
    day: { since: '2026-10-27', until: '2026-11-30', count: 12720, rate: 71.2, rvRate: 68.5, width: 2.31, rvWidth: 2.18 },
    week: { since: '2026-10-27', until: '2026-11-27', count: 12190, rate: 74.9, rvRate: 71.3, width: 4.62, rvWidth: 4.4 },
  },
  maxPain: { since: '2026-10-30', until: '2026-11-27', count: 1650, distance: 1.84, closeDistance: 2.07, strikeCount: 1650, strikeDistance: 0.41 },
} satisfies HitRates

const spyEntry = {
  symbol: 'SPY',
  targetSession: '2026-12-02',
  targetSession5: '2026-12-08',
  direction: 'UP',
  direction5: 'HOLD',
  memo: '고용 지표 발표 전이라 5일은 보류',
  actualReturn: null,
  actualReturn5: null,
  hit: null,
  hit5: null,
  appJudgment: { publicationId: 412, baseSession: '2026-12-01', modelVersion: 'composite-v1', ...spyScore },
} satisfies JournalEntry

const aaplJudgment = {
  publicationId: 405,
  baseSession: '2026-11-19',
  modelVersion: 'composite-v1',
  grade: 'NEUTRAL',
  score: -3.96,
  raw: -3.96,
  factor: 1,
  valid: 8,
  up: 2,
  neutral: 3,
  down: 3,
  split: true,
  calibration: 'calib-v1',
  events: [],
  categories: [
    { id: 'trend', value: 0 }, { id: 'momentum', value: -0.1667 }, { id: 'volatility', value: 0 }, { id: 'volume', value: -0.15 },
    { id: 'levels', value: 0 }, { id: 'positioning', value: 0.25 }, { id: 'options', value: -0.5 }, { id: 'market', value: 0.25 },
  ],
} satisfies AppJudgment

export const journalsExample = {
  targetSession: '2026-12-02',
  targetSession5: '2026-12-08',
  closedSession: null,
  entries: [
    spyEntry,
    {
      symbol: 'AAPL',
      targetSession: '2026-11-20',
      targetSession5: '2026-11-27',
      direction: 'DOWN',
      direction5: 'UP',
      memo: null,
      actualReturn: -0.62,
      actualReturn5: 1.94,
      hit: true,
      hit5: true,
      appJudgment: aaplJudgment,
    },
  ],
} satisfies Journals

export const journalRequestExample = {
  symbol: 'SPY',
  targetSession: '2026-12-02',
  direction: 'UP',
  direction5: 'HOLD',
  memo: '고용 지표 발표 전이라 5일은 보류',
} satisfies JournalRequest

export const journalSavedExample = spyEntry satisfies JournalEntry

export const tickerListExample = [
  { symbol: 'AAPL', name: 'Apple Inc.', group: 'STOCK' },
  { symbol: 'GLD', name: 'SPDR Gold Shares', group: 'OTHER_ETF' },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust', group: 'INDEX_ETF' },
] satisfies TickerItem[]

export const screenerExample = {
  publication,
  changesSince: '2026-11-30',
  items: [{
    symbol: 'AAPL', name: 'Apple Inc.', group: 'STOCK', grade: 'UP', score: 9.4, split: false, close: 356.28, changePercent: 0.42,
    recentCloses: [351.2, 354.79, 356.28], categories: [{ id: 'trend', value: 0.6 }, { id: 'positioning', value: null }],
    prior: { grade: 'NEUTRAL', score: 4.1, categories: [{ id: 'trend', value: 0.4 }, { id: 'positioning', value: null }] },
  }],
} satisfies Screener

export const accountExample = {
  cashAvailableCents: 700000, cashReservedCents: 0, createdAt: '2026-11-04T13:50:00Z',
  positions: [{ symbol: 'AAPL', quantity: 8.644287, reservedQuantity: 0, remainingCostCents: 300000, avgCostPrice: 347.05, currentPrice: 356.28,
    marketValueCents: 307979, unrealizedPnlCents: 7979, returnRate: 0.0266, halted: false }],
  totalCostCents: 300000, totalMarketValueCents: 307979, totalUnrealizedPnlCents: 7979, totalEquityCents: 1007979,
} satisfies Account

export const orderRequestExample = { clientOrderId: '0b0f7f0e-6f0c-4b0e-9a55-0f1c2d3e4f50', symbol: 'AAPL', side: 'BUY', amountCents: 100000 } satisfies OrderRequest

export const orderExample = {
  orderId: 1, ...orderRequestExample, quantity: null, status: 'OPEN', rejectReason: null, acceptedAt: '2026-12-02T18:12:10Z', eligibleFrom: '2026-12-02T18:13:00Z',
  closedAt: null, fillBarAt: null, fillPrice: null, fillQuantity: null, fillCents: null,
} satisfies Order

export const quoteExample = { symbol: 'AAPL', delayedPrice: 356.28, barAt: '2026-12-02T17:56:00Z', priceSource: 'MINUTE_BAR', halted: false,
  estimatedFillBarAt: '2026-12-02T18:13:00Z', estimatedConfirmAt: '2026-12-02T18:30:00Z' } satisfies Quote

export const errorExample = { error: { code: 'C001', message: '잘못된 요청입니다.' } } satisfies ErrorBody
