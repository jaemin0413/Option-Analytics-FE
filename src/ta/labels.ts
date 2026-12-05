import { t } from '../copy'
import type { Direction, EventType, GradeId, Group, IndicatorId } from '../types/api'

export const indicatorName = (id: IndicatorId) => t(`indicatorName.${id}`)

// API enum(Kotlin 이름) → 문구 키 조각(목업 id). 그룹과 HOLD는 이름 규칙이 달라 변환식 대신 표로 둔다.
export const copyId = {
  STRONG_UP: 'strongUp', UP: 'up', NEUTRAL: 'neutral', DOWN: 'down', STRONG_DOWN: 'strongDown', REFERENCE: 'reference',
  FOMC: 'fomc', CPI: 'cpi', JOBS: 'jobs', EARNINGS: 'earnings',
  INDEX_ETF: 'index', SECTOR_ETF: 'sector', OTHER_ETF: 'etf', STOCK: 'stock',
  HOLD: 'none',
} as const satisfies Record<GradeId | EventType | Group | Direction, string>
