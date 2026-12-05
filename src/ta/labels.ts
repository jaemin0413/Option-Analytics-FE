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

// 검색 결과 줄용: 짧은 이름 > 첫 한글 별칭 > API 이름. 별칭 첫 칸이 영문 약어일 수 있어 한글 있는 것만 고른다
export const searchName = (item: { symbol: string; name: string | null }, aliases: Record<string, string[]>) =>
  shortName[item.symbol] ?? aliases[item.symbol]?.find(a => /[가-힣]/.test(a)) ?? item.name

// 검색창용: 심볼 접두, 한글 별칭·짧은 이름·영문 이름 포함으로 거른다. 공백은 양쪽 다 뺀다.
// 순위: 심볼·별칭 완전 일치 > 접두 일치 > 포함. 같은 순위는 목록 순서를 따른다.
export function matchTickers<T extends { symbol: string; name: string | null }>(
  list: T[], aliases: Record<string, string[]>, query: string, limit = 20,
): T[] {
  const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase()
  const q = norm(query)
  if (!q) return []
  const rank = (item: T) => {
    const names = [...(aliases[item.symbol] ?? []), nameOf(item) ?? ''].map(norm).filter(Boolean)
    const symbol = item.symbol.toLowerCase()
    if (symbol === q || names.includes(q)) return 0
    if (symbol.startsWith(q) || names.some((n) => n.startsWith(q))) return 1
    if (names.some((n) => n.includes(q)) || norm(item.name ?? '').includes(q)) return 2
    return 3
  }
  return list.map((item, i) => ({ item, i, r: rank(item) })).filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r || a.i - b.i).slice(0, limit).map((x) => x.item)
}
