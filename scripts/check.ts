// 프론트 몫 검사(목업 scripts/check.ts에서 옮김). 점수 규칙 검사는 백엔드 테스트로 갔다(TASKS B3).
import { changedCategories, scorePosition, valueText } from '../src/ta/presentation'
import { mergeLevels } from '../src/ta/chart'
import { dashboardExample } from '../src/types/api.examples'
import type { CategoryValue, GradeId } from '../src/types/api'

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

for (const value of [.04999,.05001,-.04999,-.05001]) check(Math.sign(Number(valueText({id:'cmf',value}))-Math.sign(value)*.05)===Math.sign(value-Math.sign(value)*.05),'CMF threshold precision')

// 목업은 모든 종목의 전날·오늘 분석으로 돌렸다. 여기선 계약 예시의 등급 변화 행으로 같은 규칙을 본다.
const gradeRank: Record<string, number> = { STRONG_DOWN: -2, DOWN: -1, NEUTRAL: 0, UP: 1, STRONG_UP: 2 }
for (const { symbol, prior, current } of dashboardExample.changes) {
  const sign = Math.sign((gradeRank[current.grade] ?? 0) - (gradeRank[prior.grade] ?? 0)) || Math.sign(current.score - prior.score) || 1
  const delta = (c: CategoryValue) => ((c.value ?? 0) - (prior.categories.find(p => p.id === c.id)!.value ?? 0)) * sign
  const picks = changedCategories(current, prior)
  check(picks.length > 0, 'change reason not empty '+symbol)
  if (current.categories.some(c => delta(c) > 0)) check(picks.every(c => delta(c) > 0), 'change reason follows grade direction '+symbol)
}

console.log(`check PASS · ${assertions} assertions`)
