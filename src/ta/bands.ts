// 종목 찾기의 계산. React 없이 scripts/check.ts에서 검사한다
// 한 달 새 등락 구간. 많이 오른 쪽부터
export const BANDS = ['surge', 'rise', 'flat', 'fall', 'plunge'] as const

// 최근 20거래일 처음과 끝의 등락(%). 종가가 20개가 안 되면 null
export const monthChange = (closes: number[]) => closes.length < 20 ? null : (closes[closes.length - 1] - closes[0]) / closes[0] * 100

export const bandOf = (percent: number | null) =>
  percent == null ? null : percent >= 10 ? 0 : percent >= 3 ? 1 : percent >= -3 ? 2 : percent >= -10 ? 3 : 4

// 하루 등락 정렬(direction 1은 많이 오른 순, -1은 많이 내린 순). 값이 없으면 어느 쪽이든 맨 뒤
export const byDayChange = (direction: 1 | -1) => (a: { changePercent: number | null }, b: { changePercent: number | null }) =>
  a.changePercent == null || b.changePercent == null ? Number(a.changePercent == null) - Number(b.changePercent == null) : (b.changePercent - a.changePercent) * direction
