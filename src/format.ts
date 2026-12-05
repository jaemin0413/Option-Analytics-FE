const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

// 'YYYY-MM-DD' -> 'MM-DD(요일)'
export function day(iso: string | null | undefined): string {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-').map(Number)
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${iso.slice(5)}(${weekday})`
}

export function num(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined) return '—'
  return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

// 반올림해서 0이면 부호를 안 붙인다 (목업 동작)
export function signed(v: number, digits = 2): string {
  const sign = Number(Math.abs(v).toFixed(digits)) === 0 ? '' : v < 0 ? '−' : '+'
  return sign + Math.abs(v).toFixed(digits)
}

// 정규장 시작(뉴욕 오전 9시 반)을 KST로. 서머타임이면 한 시간 이르다
export function marketOpenKst(iso: string): { at: Date; label: string } {
  const [y, m, d] = iso.split('-').map(Number)
  let at = new Date(Date.UTC(y, m - 1, d, 13, 30))
  const etHour = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(at)
  if (etHour !== '9') at = new Date(Date.UTC(y, m - 1, d, 14, 30))
  const label = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
  return { at, label }
}

export const usd = (value: number) => '$' + num(value)
