import { Fragment, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { oa } from '../api'
import { t } from '../copy'
import { Heading, Message } from '../components/Content'
import { signed } from '../format'
import { copyId, indicatorName } from '../ta/labels'
import { useLoad } from '../useLoad'
import type { CategoryId, ExperimentId, ExperimentRow, Group, HitRates, IndicatorId, StatRow, VerifyScope } from '../types/api'

const groups: Group[] = ['INDEX_ETF', 'SECTOR_ETF', 'STOCK', 'OTHER_ETF']
// API enum을 소문자로 바꾸면 문구 키 조각(목업 id)과 같다
const lower = <S extends string>(value: S) => value.toLowerCase() as Lowercase<S>
// 스큐·기간구조는 실수집분부터 쌓아서 백테스트에서 빠지는 까닭이 미결제약정이 아니라 과거 옵션 IV다(SPEC 3절)
const ivHistory: string[] = ['skew', 'termContrarian', 'termMomentum'] satisfies ExperimentId[]

export function HitRate() {
  const [params] = useSearchParams(), groupParam = params.get('group')
  // 종목 화면 링크가 그룹을 API 값이나 목업 id 어느 쪽으로 넘겨도 받는다
  const initialGroup = groups.find(g => g === groupParam || copyId[g] === groupParam) ?? null
  const [scope, setScope] = useState<VerifyScope>({ horizon: 5, mode: 'LIVE', group: initialGroup, event: null, valid: null, state: null })
  const [filters, setFilters] = useState(false)
  // 객체가 아니라 값으로 비교해야 눌린 칩을 다시 눌러도 요청이 안 나간다
  const { data, error } = useLoad(() => oa.hitRates(scope), Object.values(scope))
  function filter<K extends keyof VerifyScope>(key: K, value: VerifyScope[K]) { setScope(s => ({ ...s, [key]: value })) }
  return <div className="screen verification-page"><title>OA · 과거 성적</title><h1><Message id="page.verify" /></h1>
    <div className="row spread verify-scope"><p><Message id="verify.scope" vars={{ days: scope.horizon, group: scope.group ? t(`group.${copyId[scope.group]}`) : t('verify.allSubjects'), mode: t(`mode.${lower(scope.mode)}`), since: shortDate(data?.since), until: shortDate(data?.until) }} /> {scope.mode === 'BACKTEST' && <span className="badge warning"><Message id="verify.currentComposition" /></span>}</p><button className="plain-action" aria-expanded={filters} aria-controls="verify-filters" onClick={() => setFilters(!filters)}><Message id="verify.conditions" /></button></div>
    <section className="card filters" id="verify-filters" hidden={!filters}><div className="filter-grid">
      <fieldset><legend><Message id="filter.horizon" /></legend><div className="chips">{([1, 5, 20] as const).map(v => <button key={v} aria-pressed={scope.horizon === v} onClick={() => filter('horizon', v)}>{v}D</button>)}</div></fieldset>
      <fieldset><legend><Message id="filter.group" /></legend><div className="chips">{[null, ...groups].map(id => <button key={id ?? 'all'} aria-pressed={scope.group === id} onClick={() => filter('group', id)}><Message id={`group.${id ? copyId[id] : 'all'}`} /></button>)}</div></fieldset>
      <fieldset><legend><Message id="filter.mode" /></legend><div className="chips">{(['LIVE', 'BACKTEST'] as const).map(id => <button key={id} aria-pressed={scope.mode === id} onClick={() => filter('mode', id)}><Message id={`mode.${lower(id)}`} /></button>)}</div></fieldset>
    </div><details className="advanced-filters"><summary><Message id="filter.advanced" /></summary><div className="filter-grid">
      <fieldset><legend><Message id="filter.event" /></legend><div className="chips">{([null, 'EXCLUDED', 'ONLY'] as const).map(id => <button key={id ?? 'all'} aria-pressed={scope.event === id} onClick={() => filter('event', id)}><Message id={`eventFilter.${id ? lower(id) : 'all'}`} /></button>)}</div></fieldset>
      <fieldset><legend><Message id="filter.coverage" /></legend><div className="chips">{([null, 8, 7, 6] as const).map(id => <button key={id ?? 'all'} aria-pressed={scope.valid === id} onClick={() => filter('valid', id)}>{id ? id + '/8' : t('group.all')}</button>)}</div></fieldset>
      <fieldset><legend><Message id="filter.state" /></legend><div className="chips">{([null, 'SPLIT', 'ALIGNED'] as const).map(id => <button key={id ?? 'all'} aria-pressed={scope.state === id} onClick={() => filter('state', id)}><Message id={`state.${id ? lower(id) : 'all'}`} /></button>)}</div></fieldset>
    </div></details></section>
    {error ? <p className="err" role="alert" style={{ overflowWrap: 'anywhere' }}><Message id="load.error" vars={{ message: error }} /></p> : data ? <Report data={data} horizon={scope.horizon} /> : <p className="muted" role="status"><Message id="load.pending" /></p>}
    <Link className="action-link" to="/journal"><Message id="action.myJournal" /></Link>
  </div>
}

function Report({ data, horizon }: { data: HitRates; horizon: number }) {
  const gradeScale = Math.max(0, ...data.grades.map(g => Math.abs(g.value ?? 0)))
  const quintileScale = Math.max(0, ...data.quintiles.map(q => Math.abs(q.value ?? 0)))
  const comparison = [
    { id: 'composite', label: t('composite'), rate: data.rate, ic: data.ic },
    { id: 'baseline.up', label: t('baseline.up'), rate: data.baseline, ic: null },
    { id: 'baseline.prior', label: t('baseline.prior'), rate: data.prior, ic: null },
    { id: 'baseline.trend', label: t('baseline.trend'), rate: data.trend, ic: null },
    // 일정 계수는 방향을 바꾸지 않아 원점수 적중률은 종합과 같다. 원점수는 순위 상관만 본다(API.md 정한 것 20)
    { id: 'raw', label: t('verify.raw'), rate: null, ic: data.rawIc },
  ].map(row => ({ ...row, count: data.scored, unavailable: false, displayOnly: false }))
  const maxPain = data.maxPain
  return <>
    <section className="card verify-verdict" data-days={data.tradingDays} data-total={data.scored}>
      <h1>{data.verdict === 'PENDING' ? <Message id="verify.waiting" /> : data.verdict === 'EARLY' ? <Message id="verify.conclusion.early" vars={{ days: data.tradingDays }} /> : <Message id={`verify.conclusion.${lower(data.verdict)}`} />}</h1>
      <strong className="big verdict-rate">{percentage(data.rate)}</strong>
      <RateBar label={t('verify.app')} value={data.rate} tone="app" /><RateBar label={t('verify.alwaysUp')} value={data.baseline} tone="baseline" />
      <p className="small"><Message id="verify.sample" vars={{ days: data.tradingDays, count: number(data.scored) }} /></p>
      <p className="small"><Message id="verify.exclusions" vars={{ neutral: number(data.neutral), missing: number(data.reference) }} /></p>
    </section>
    <section className="card" id="verify-directions"><Heading title={<Message id="verify.directions" />} /><p className="small"><Message id="verify.directions.note" /></p>
      {(['up', 'down'] as const).map(id => <div className="verify-row" key={id} data-direction={id}><p><Message id={`verify.direction.${id}`} /></p><RateBar label={number(data.directions[id].count) + '건'} value={data.directions[id].rate} tone={id} /></div>)}
    </section>
    {/* 막대 길이는 등급 중 가장 큰 평균 등락에 맞춘다 */}
    <section className="card" id="verify-grades"><Heading title={<Message id="verify.grades" />} /><p className="small"><Message id="verify.grades.note" vars={{ days: horizon }} /></p><p><Message id={`verify.grades.${lower(data.gradeVerdict)}`} /></p>
      {data.grades.map(g => <div className="verify-row grade-result" data-grade={copyId[g.id]} data-count={g.count} key={g.id}>
        <b><Message id={`grade.${copyId[g.id]}`} /></b><div className="return-track" aria-label={t('verify.averageReturn', { days: horizon })}><i className={(g.value ?? 0) < 0 ? 'negative' : 'positive'} style={{ left: (g.value ?? 0) < 0 ? undefined : '50%', right: (g.value ?? 0) < 0 ? '50%' : undefined, width: (gradeScale ? Math.abs(g.value ?? 0) / gradeScale * 50 : 0) + '%' }} /></div>
        <span className="small"><Message id="verify.averageReturn" vars={{ days: horizon }} /> {distance(g.value, true)}</span>
        <span>{g.id === 'NEUTRAL' ? <Message id="verify.neutralCount" vars={{ count: number(g.count) }} /> : <Message id="verify.rateCount" vars={{ rate: percentage(g.rate), count: number(g.count) }} />}</span>
      </div>)}
    </section>
    <section className="card" id="verify-categories"><Heading title={<Message id="verify.categories" />} /><p className="small"><Message id="verify.note.categories" /></p>
      {data.categories.map(c => { const id = c.id as CategoryId; return <div className="verify-row" data-category={id} key={id}><b><Message id={`cat.${id}`} /></b><p className="small"><Message id={`cat.${id}.sub`} /></p>
        {c.unavailable ? <p><Message id="verify.categoryUnavailable" /></p> : <><RateBar label={number(c.count) + '건'} value={c.rate} tone="app" /><p className="small"><Message id="verify.categoryBaseline" vars={{ rate: percentage(c.baseline) }} /></p></>}
      </div> })}
    </section>
    {/* 범위는 기간 필터와 상관없이 다음 거래일·주간 둘을 늘 받고, 줄마다 자기 평가 기간과 건수를 단다 */}
    <section className="card" id="verify-range"><Heading title={<Message id="verify.range" />} /><p className="small"><Message id="verify.range.note" /></p><p className="small"><Message id="verify.filterFree" /></p>
      {(['day', 'week'] as const).map(id => { const range = data.ranges[id]; return <Fragment key={id}>
        <p><Message id="verify.range.coverage" vars={{ period: id === 'week' ? t('verify.weekly') : t('verify.period', { days: 1 }), rate: percentage(range.rate), baseline: percentage(range.rvRate) }} /></p>
        <p className="small"><Message id="verify.range.width" vars={{ width: distance(range.width), baseline: distance(range.rvWidth) }} /></p>
        <p className="small">{dates(range.since, range.until)} · {number(range.count)}건</p>
      </Fragment> })}
    </section>
    <section className="card" id="verify-distance"><Heading title={<Message id="verify.distance" />} /><p className="small"><Message id="verify.distance.note" /></p><p className="small"><Message id="verify.filterFree" /></p>
      {!maxPain ? <p><Message id="verify.unavailable" /></p> : <><p className="distance-values"><Message id="verify.distance.values" vars={{ distance: distance(maxPain.distance), baseline: distance(maxPain.closeDistance) }} /></p><p className="small"><Message id="verify.distance.count" vars={{ count: number(maxPain.count), distance: distance(maxPain.strikeDistance), strikes: number(maxPain.strikeCount) }} /></p><p className="small">{dates(maxPain.since, maxPain.until)}</p></>}
    </section>
    <section className="card" id="verify-comparison"><Heading title={<Message id="verify.comparison" />} tip="verification" /><p className="small"><Message id="verify.comparison.note" /></p><p className="small"><Message id="verify.ic.note" /></p>
      <ResultTable rows={comparison} />
      <h3><Message id="verify.quintiles" /></h3><p className="small"><Message id="verify.quintiles.note" /></p><div className="quintiles">{data.quintiles.map((q, i) => <div key={i}><span className="quintile-area"><i className={(q.value ?? 0) < 0 ? 'negative' : 'positive'} style={{ height: (quintileScale ? Math.abs(q.value ?? 0) / quintileScale * 50 : 0) + '%', bottom: (q.value ?? 0) >= 0 ? '50%' : undefined, top: (q.value ?? 0) < 0 ? '50%' : undefined }} /></span><b>{distance(q.value, true)}</b><small>Q{i + 1} · n={q.count}</small></div>)}</div>
    </section>
    <section className="card" id="verify-details"><Heading title={<Message id="verify.details" />} /><p className="small"><Message id="verify.details.note" /></p>
      <details><summary><Message id="tab.indicators" /></summary><p className="small"><Message id="verify.note.indicators" /></p><ResultTable rows={data.indicators.map(row => ({ ...row, label: indicatorName(row.id as IndicatorId) }))} /></details>
      <details><summary><Message id="tab.experiments" /></summary><p className="small"><Message id="verify.note.experiments" /></p><ResultTable examples rows={data.experiments.map(row => ({ ...row, label: t(`experiment.${row.id as ExperimentId}`), example: spyValue(row) }))} /></details>
    </section>
  </>
}

function RateBar({ label, value, tone }: { label: string; value: number | null; tone: 'app' | 'baseline' | 'up' | 'down' }) {
  return <div className="rate-row"><span>{label}</span><span className="rate-track"><i className={'rate-fill ' + tone} style={{ width: (value ?? 0) + '%' }} /></span><b>{percentage(value)}</b></div>
}
type TableRow = Pick<StatRow, 'count' | 'rate' | 'ic' | 'unavailable' | 'displayOnly'> & { id: string; label: string; example?: string }
function ResultTable({ rows, examples }: { rows: TableRow[]; examples?: boolean }) {
  return <div className="table-scroll"><table><thead><tr><th><Message id="table.subject" /></th>{examples && <th>SPY <Message id="table.value" /></th>}<th><Message id="stat.rate" /></th><th>n</th><th><Message id="stat.ic" /></th></tr></thead><tbody>{rows.map(row => {
    const off = row.unavailable || row.displayOnly
    return <tr key={row.id}><th>{row.label}{row.unavailable && <small><Message id={ivHistory.includes(row.id) ? 'verify.ivUnavailable' : 'verify.categoryUnavailable'} /></small>}{row.displayOnly && <small><Message id="displayOnly" /></small>}</th>{examples && <td>{row.example}</td>}<td>{off || !row.count ? '—' : percentage(row.rate)}</td><td>{off ? '—' : number(row.count)}</td><td>{off ? '—' : row.ic?.toFixed(2) ?? '—'}</td></tr>
  })}</tbody></table></div>
}
function spyValue(row: ExperimentRow) {
  if (row.spyValue == null) return '—'
  return row.id === 'skew' ? row.spyValue + 'pp' : row.id === 'sentiment' ? String(row.spyValue) : row.spyValue.toFixed(2)
}
function percentage(value: number | null) { return value == null ? '—' : Math.round(value) + '%' }
function distance(value: number | null, sign = false) { return value == null ? '—' : (sign ? signed(value) : value.toFixed(2)) + '%' }
function number(value: number) { return value.toLocaleString('en-US') }
function shortDate(value: string | null | undefined) { if (!value) return '—'; const [, month, day] = value.split('-'); return Number(month) + '/' + Number(day) }
function dates(since: string | null, until: string | null) { return since && until ? shortDate(since) + '–' + shortDate(until) : '—' }
