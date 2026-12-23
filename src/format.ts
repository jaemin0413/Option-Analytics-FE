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

export const usd = (value: number | null) => value == null ? '—' : '$' + num(value)

// 모의투자 금액은 센트, 수익률은 비율로 온다
const sign = (v: number) => v > 0 ? '+' : v < 0 ? '−' : ''
export const cents = (v: number | null) => usd(v == null ? null : v / 100)
export const gain = (v: number | null) => v == null ? '—' : sign(v) + '$' + num(Math.abs(v) / 100)
export const pct = (v: number | null) => v == null ? '—' : sign(v) + num(Math.abs(v * 100)) + '%'
export const tone = (v: number | null) => !v ? 'flat' : v > 0 ? 'up' : 'down'
export const quantity = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 6 }) + '주'
// 한국 시각 'M. D. HH:mm'
export const kst = (iso: string) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))

// 'YYYY-MM-DD' 바로 앞 평일.
// shortcut: 휴장일 달력이 없어 주말만 건너뛴다. 휴장 다음 날엔 바로 앞 거래일이어도 다르게 나온다. 달력이 응답에 오면 바꾼다
export function previousWeekday(iso: string): string {
  const at = new Date(iso + 'T00:00:00Z')
  do at.setUTCDate(at.getUTCDate() - 1); while (at.getUTCDay() === 0 || at.getUTCDay() === 6)
  return at.toISOString().slice(0, 10)
}
