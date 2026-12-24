// 프론트 몫 검사(목업 scripts/check.ts에서 옮김). 점수 규칙 검사는 백엔드 테스트로 갔다(TASKS B3).
import { readdirSync, readFileSync } from 'node:fs'
import { copy, type CopyKey } from '../src/copy'
import { monthDay, monthlyReference, optionsState, scorePosition, valueText } from '../src/ta/presentation'
import { matchTickers, searchName } from '../src/ta/labels'
import { mergeLevels } from '../src/ta/chart'
import { parseBody } from '../src/api'
import { cents, gain, pct, previousWeekday, quantity, tone } from '../src/format'
import { bandOf, byDayChange, monthChange } from '../src/ta/bands'
import type { GradeId, Options } from '../src/types/api'

let assertions = 0
const check = (condition: unknown, message: string) => { if (!condition) throw new Error(message); assertions++ }

// 등급은 백엔드 값이라 calib-v1 경계(6, 16.9, 과반 충족)로 기대 등급만 만든다.
const intervals: Record<GradeId, number[]> = { STRONG_DOWN: [0,15], DOWN: [15,35], NEUTRAL: [35,65], UP: [65,85], STRONG_UP: [85,100], REFERENCE: [0,100] }
for (const sign of [-1, 1]) {
  for (const score of [0,5.999,6,16.86,16.9,50,100]) {
    const label: GradeId = score < 6 ? 'NEUTRAL' : score < 16.9 ? (sign > 0 ? 'UP' : 'DOWN') : sign > 0 ? 'STRONG_UP' : 'STRONG_DOWN'
    const position = scorePosition({ score: sign*score, grade: label })!
    check(position >= intervals[label][0]-1e-8 && position <= intervals[label][1]+1e-8, 'marker inside own grade '+label)
  }
  check(scorePosition({ score: sign*99, grade: sign > 0 ? 'UP' : 'DOWN' }) === (sign > 0 ? 85 : 15), 'no majority dot at side edge')
}
check(scorePosition({ score: 100, grade: 'REFERENCE' }) === null, 'no official dot for reference')

check(mergeLevels([{price:100,kinds:['put']},{price:100.5,kinds:['pain']}]).length===1,'merge within 0.5 percent')
check(mergeLevels([{price:100,kinds:['put']},{price:100.51,kinds:['pain']}]).length===2,'distinct outside 0.5 percent')

// 등급 변화 비교일 안내(정한 것 24): 월요일 앞은 금요일
check(previousWeekday('2026-12-01') === '2026-11-30' && previousWeekday('2026-11-30') === '2026-11-27', 'previous weekday skips weekend')

for (const value of [.04999,.05001,-.04999,-.05001]) check(Math.sign(Number(valueText({id:'cmf',value}))-Math.sign(value)*.05)===Math.sign(value-Math.sign(value)*.05),'CMF threshold precision')

// 옵션 만기 상태: expiryType이 없는 이전 응답도 읽고, 월물 참고값은 MONTHLY에서만
{
  const o = (part: Partial<Options>) => ({ put: 350, pain: 353, call: 360, strikesExpiry: '2027-01-15', ...part }) as Options
  check([null, o({ expiryType: 'WEEKLY' }), o({ expiryType: 'MONTHLY' }), o({ expiryType: null }), o({}), o({ strikesExpiry: null })].map(optionsState).join()
    === 'missing,weekly,monthly,noWeekly,weekly,noWeekly', 'options expiry state')
  const monthly = o({ expiryType: 'MONTHLY' })
  check(monthlyReference(monthly, 'maxpain') === '353' && monthlyReference(monthly, 'walls') === '풋 350 · 콜 360', 'monthly reference values')
  check(monthlyReference(o({ expiryType: 'MONTHLY', pain: null }), 'maxpain') === null && monthlyReference(o({ expiryType: 'MONTHLY', put: null, call: null }), 'walls') === null
    && monthlyReference(o({ expiryType: 'WEEKLY' }), 'maxpain') === null, 'no reference for empty or weekly values')
  check(monthDay('2027-01-05') === '1/5' && monthDay(null) === '', 'month/day')
}

// 종목 찾기 한 달 구간: ±3·±10 경계, 종가 20개 미만은 구간 없음
check([10, 9.99, 3, 2.99, -3, -3.01, -10, -10.01].map(bandOf).join() === '0,1,1,2,2,3,3,4', 'month band boundaries')
check(bandOf(null) === null && monthChange(Array(19).fill(100)) === null, 'no month band under 20 closes')
for (const [last, band] of [[110, 0], [103, 1], [97, 2], [90, 3]]) check(bandOf(monthChange([...Array(19).fill(100), last])) === band, 'month band from closes '+last)
const days = [{ changePercent: null }, { changePercent: -1 }, { changePercent: 2 }]
check([...days].sort(byDayChange(1)).map(d => d.changePercent).join() === '2,-1,' && [...days].sort(byDayChange(-1)).map(d => d.changePercent).join() === '-1,2,', 'day sort keeps null last')

// 서버가 문자열로 보낸 NaN은 값 없음, 이름 같은 다른 글자는 그대로
check(JSON.stringify(parseBody('{"a":"NaN","b":["-Infinity",1.5],"c":"NAN"}')) === '{"a":null,"b":[null,1.5],"c":"NAN"}', 'non-finite numbers become null')

// 모의투자 금액은 센트, 수익률은 비율
check(cents(123456) === '$1,234.56' && cents(0) === '$0.00' && cents(null) === '—', 'cents format')
check(gain(-50) === '−$0.50' && gain(123456) === '+$1,234.56' && gain(0) === '$0.00' && gain(null) === '—', 'gain format')
check(pct(.0266) === '+2.66%' && pct(-.1) === '−10.00%' && pct(null) === '—', 'ratio format')
check(tone(1) === 'up' && tone(-1) === 'down' && tone(0) === 'flat' && tone(null) === 'flat' && quantity(8.6442871) === '8.644287주', 'tone and quantity')

// 종목 검색(F10): 한글 별칭·공백 무시·대소문자 무시, 별칭 없는 심볼은 목록에 있을 때만
{
  const list = [{ symbol: 'GOOG', name: 'Alphabet C' }, { symbol: 'GOOGL', name: 'Alphabet' }, { symbol: 'WDC', name: 'Western Digital' },
    { symbol: 'AAPL', name: 'Apple Inc.' }, { symbol: 'AAP', name: 'Advance Auto Parts' }]
  const al = { AAPL: ['애플'], GOOG: ['구글'], GOOGL: ['구글'], WDC: ['웨스턴 디지털'], NVDA: ['엔비디아'] }
  const syms = (q: string) => matchTickers(list, al, q).map(i => i.symbol)
  check(syms('애플')[0] === 'AAPL', 'search 애플 -> AAPL')
  check(syms('웨스턴디지털').join() === 'WDC', 'search ignores whitespace')
  check(syms('aapl')[0] === 'AAPL' && syms('aap')[0] === 'AAP', 'search symbol exact before prefix')
  check(syms('구글').sort().join() === 'GOOG,GOOGL', 'search 구글 -> GOOG and GOOGL')
  check(syms('엔비디아').length === 0 && syms('zzzz').length === 0, 'search unknown or unlisted -> empty')
  const sn = (symbol: string, name: string) => searchName({ symbol, name }, { AAPL: ['애플'], ADM: ['ADM', '아처 대니얼스 미들랜드'], AES: ['AES'], SPY: ['에스앤피'] })
  check(sn('AAPL', 'Apple Inc.') === '애플' && sn('ADM', 'Archer-Daniels') === '아처 대니얼스 미들랜드', 'searchName first Hangul alias')
  check(sn('AES', 'AES Corp') === 'AES Corp' && sn('SPY', 'SPDR') === 'S&P 500', 'searchName falls back to name, short name wins')
}

// 문구 키(F11·F12). 코드에 적힌 키는 copy.ts에 있어야 하고, id="키"·t('키', {…})·topic/tip="주제"로 부른 문구의 {변수}는 다 넘겨야 한다.
// `grade.${…}`처럼 조립한 키는 앞부분만 알 수 있어 그 접두사 아래 키는 다 쓰는 것으로 친다. 그래서 안 쓰는 키 검사는 접두사 밖에서만 믿을 수 있다.
const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory()
  ? ['fixtures', 'types'].includes(e.name) ? [] : sources(`${dir}/${e.name}`)
  : /\.tsx?$/.test(e.name) && e.name !== 'copy.ts' ? [readFileSync(`${dir}/${e.name}`, 'utf8')] : [])
const code = sources('src').join('\n')
const keys = Object.keys(copy), spaces = new Set(keys.map(k => k.split('.')[0]))
const topicKeys = (topic: string) => [`tip.${topic}.simple`, `tip.${topic}.detail`]
const literals = [...code.matchAll(/['"]([\w.]+)['"]/g)].map(m => m[1])
const used = new Set([...literals, ...[...code.matchAll(/\b(?:topic|tip)="(\w+)"/g)].flatMap(m => topicKeys(m[1]))])
for (const key of used) if (key.includes('.') && spaces.has(key.split('.')[0])) check(key in copy, 'copy key exists '+key)
const dynamic = [...new Set([...code.matchAll(/`([a-zA-Z][\w.]*\.)\$\{/g)].map(m => m[1]))]
const unused = keys.filter(k => !used.has(k) && !dynamic.some(p => k.startsWith(p)))
check(unused.length === 0, 'unused copy keys: '+unused.join(', '))
// 객체 리터럴의 최상위 키. 펼침(...)이 있거나 객체가 아니면 모른다(null).
function objectKeys(from: number) {
  if (code[from] !== '{') return null
  const names = new Set<string>()
  let depth = 0, part = ''
  for (const c of code.slice(from)) {
    if ('({['.includes(c) && ++depth === 1) continue
    if (')}]'.includes(c) && --depth === 0) break
    if (depth > 1) continue
    if (c !== ',') { part += c; continue }
    names.add(part.trim()); part = ''
  }
  names.add(part.trim())
  const found = [...names].filter(Boolean)
  return found.some(p => p.startsWith('...')) ? null : new Set(found.map(p => p.match(/^\w+/)?.[0] ?? p))
}
for (const m of code.matchAll(/\b(id|topic|tip)="([\w.]+)"(\s+vars=\{\s*)?|\bt\('([\w.]+)'(\s*,\s*)?/g)) {
  const names = m[4] ? [m[4]] : m[1] === 'id' ? [m[2]] : topicKeys(m[2])
  if (!names.every(k => k in copy)) continue
  const vars = m[3] || m[5] ? objectKeys(m.index + m[0].length) : new Set<string>()
  if (!vars) continue
  for (const key of names) for (const [, name] of copy[key as CopyKey].matchAll(/\{(\w+)\}/g)) check(vars.has(name), `copy var {${name}} passed for ${key}`)
}
console.log('copy keys built from prefixes: ' + dynamic.join(' '))

console.log(`check PASS · ${assertions} assertions`)
