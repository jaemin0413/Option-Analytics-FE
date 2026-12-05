import { t } from '../copy'
import type { Direction, EventType, GradeId, Group, IndicatorId, Sentiment } from '../types/api'

export const indicatorName = (id: IndicatorId) => t(`indicatorName.${id}`)

// API enum(Kotlin 이름) → 문구 키 조각(목업 id). 그룹과 HOLD는 이름 규칙이 달라 변환식 대신 표로 둔다.
export const copyId = {
  STRONG_UP: 'strongUp', UP: 'up', NEUTRAL: 'neutral', DOWN: 'down', STRONG_DOWN: 'strongDown', REFERENCE: 'reference',
  FOMC: 'fomc', CPI: 'cpi', JOBS: 'jobs', EARNINGS: 'earnings',
  INDEX_ETF: 'index', SECTOR_ETF: 'sector', OTHER_ETF: 'etf', STOCK: 'stock',
  HOLD: 'none',
  EXTREME_FEAR: 'extremeFear', FEAR: 'fear', GREED: 'greed', EXTREME_GREED: 'extremeGreed',
} as const satisfies Record<GradeId | EventType | Group | Direction | Sentiment['rating'], string>

// 지수·섹터 ETF는 목업처럼 짧은 이름을 쓴다. API는 영문 이름만 주고 섹터는 null도 와서, 나머지 종목만 API 이름을 쓴다
const shortName: Record<string, string> = {
  SPY: 'S&P 500', QQQ: 'Nasdaq 100', IWM: 'Russell 2000', DIA: 'Dow Jones',
  XLB: '소재', XLC: '커뮤니케이션', XLE: '에너지', XLF: '금융', XLI: '산업재', XLK: '기술',
  XLP: '필수소비재', XLRE: '부동산', XLU: '유틸리티', XLV: '헬스케어', XLY: '경기소비재',
}
export const nameOf = (item: { symbol: string; name: string | null }) => shortName[item.symbol] ?? item.name
