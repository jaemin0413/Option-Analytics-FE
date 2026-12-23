import { Fragment, useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, oa, tokens } from '../api'
import { CategoryStrip, Grade } from '../components/Assessment'
import { Message } from '../components/Content'
import { t } from '../copy'
import { day, pct, previousWeekday, tone, usd } from '../format'
import { BANDS, bandOf, byDayChange, monthChange } from '../ta/bands'
import { copyId, nameOf } from '../ta/labels'
import { useLoad } from '../useLoad'
import type { GradeId, Screener, ScreenerItem } from '../types/api'

// 공개 발표가 하나도 없으면(404 M001) 고장이 아니라 빈 상태다
const load = () => oa.screener().catch((e: unknown) => {
  if (e instanceof ApiError && e.code === 'M001') return 'empty' as const
  throw e
})

const ZONES: GradeId[] = ['STRONG_DOWN', 'DOWN', 'NEUTRAL', 'UP', 'STRONG_UP']
const GROUPS = ['all', 'stock', 'sector', 'etf'] as const
type Kept = { grades: GradeId[]; group: typeof GROUPS[number]; fresh: boolean; sort: 'score' | 'rise' | 'fall'; band: number | null }
// 종목을 보고 돌아와도 고른 칸이 남는다
let kept: Kept = { grades: ZONES, group: 'all', fresh: false, sort: 'score', band: null }

// 지수 ETF는 몇 개뿐이라 기타 ETF에 넣는다
const kindOf = (s: ScreenerItem) => s.group === 'STOCK' ? 'stock' : s.group === 'SECTOR_ETF' ? 'sector' : 'etf'
const changed = (s: ScreenerItem) => s.prior != null && s.prior.grade !== s.grade
const gradeName = (grade: GradeId) => t(`grade.${copyId[grade]}`)

function Area({ values, symbol }: { values: number[]; symbol: string }) {
  if (values.length < 2) return <div className="map-area" />
  const lo = Math.min(...values), hi = Math.max(...values), color = values[values.length - 1] >= values[0] ? '#F04452' : '#3182F6'
  const line = values.map((v, i) => `${(i / (values.length - 1) * 300).toFixed(1)} ${(76 - (v - lo) / (hi - lo || 1) * 70).toFixed(1)}`).join('L')
  return <svg className="map-area" viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label={t('stocks.chart', { symbol, days: values.length })}>
    <defs><linearGradient id={'g-' + symbol} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".18" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
    <path d={`M${line}L300 80L0 80Z`} fill={`url(#g-${symbol})`} /><path d={'M' + line} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>
}

function Finder({ data, held }: { data: Screener; held: Set<string> }) {
  const [pick, setPick] = useState(kept), [limit, setLimit] = useState(12)
  const change = (next: Partial<Kept>) => { kept = { ...pick, ...next }; setPick(kept); setLimit(12) }
  const { grades, group, fresh, sort, band } = pick, { publication, changesSince } = data
  const listed = data.items.filter(s => s.grade !== 'REFERENCE'), base = fresh ? listed.filter(changed) : listed
  const bandFor = (s: ScreenerItem) => bandOf(monthChange(s.recentCloses))
  // 표에서 고른 칸이 먼저, 종류는 그 칸 안에서만 거른다
  const inCell = base.filter(s => grades.includes(s.grade) && (band == null || bandFor(s) === band))
  const inGroup = (id: Kept['group']) => id === 'all' ? inCell : inCell.filter(s => kindOf(s) === id)
  const rows = [...inGroup(group)].sort(sort === 'score'
    ? (a, b) => grades.length === 1 ? Math.abs(b.score) - Math.abs(a.score) : b.score - a.score
    : byDayChange(sort === 'rise' ? 1 : -1))
  const cells = BANDS.map((_, k) => ZONES.map(g => base.filter(s => s.grade === g && bandFor(s) === k).sort((a, b) => Math.abs(b.score) - Math.abs(a.score))))
  const most = Math.max(1, ...cells.flat().map(c => c.length))
  const picked = grades.length === 1, clear = () => change({ grades: ZONES, band: null, group: 'all' })
  const chosen = !picked ? t('stocks.all') : band == null ? gradeName(grades[0]) : t('stocks.picked', { grade: gradeName(grades[0]), band: t(`stocks.band.${BANDS[band]}`) })
  // 비교한 발표가 바로 앞 평일이 아니면 '어제' 대신 날짜를 쓴다
  const yesterday = changesSince === previousWeekday(publication.baseSession)
  return <>
    <section className="map card" aria-label={t('stocks.map')}>
      <div className="row spread map-head"><h2><Message id="stocks.title" /></h2>
        <label className="row strong-only"><input type="checkbox" checked={fresh} onChange={e => change({ fresh: e.target.checked, group: 'all' })} /><Message id="stocks.fresh" vars={{ count: listed.filter(changed).length }} /></label></div>
      <div className="grid-map"><span className="grid-corner small"><Message id="stocks.corner" /></span>
        {ZONES.map(g => { const on = band == null && picked && grades[0] === g
          return <button key={g} type="button" className={'grid-head ' + g} aria-pressed={on} onClick={() => on ? clear() : change({ grades: [g], band: null, group: 'all' })}>{gradeName(g)}<b>{base.filter(s => s.grade === g).length}</b></button> })}
        {BANDS.map((id, k) => <Fragment key={id}><span className="grid-side">{t(`stocks.band.${id}`)}</span>{ZONES.map((g, x) => {
          const list = cells[k][x], on = band === k && picked && grades[0] === g
          return <button key={g} type="button" disabled={!list.length} aria-pressed={on} aria-label={t('stocks.cell', { grade: gradeName(g), band: t(`stocks.band.${id}`), count: list.length })}
            className={'grid-cell ' + g + (picked && !on && !(band == null && grades[0] === g) ? ' off' : '')}
            style={{ '--amount': `${list.length ? 12 + list.length / most * 78 : 0}%` } as CSSProperties} onClick={() => on ? clear() : change({ grades: [g], band: k, group: 'all' })}><b>{list.length || ''}</b><small>{list.slice(0, 3).map(s => s.symbol).join(' ')}</small></button> })}</Fragment>)}</div>
    </section>
    <section className="cell-stocks" aria-label={t('stocks.picked.label')}>
      <div className="row cell-title"><h2 role="status">{chosen} <span><Message id="stocks.count" vars={{ count: inCell.length }} /></span></h2>{picked && <button type="button" className="plain-action" onClick={clear}><Message id="stocks.clear" /></button>}</div>
      <div className="stock-filter"><div className="chips" role="group" aria-label={t('stocks.kind.label')}>{GROUPS.map(id => { const n = inGroup(id).length
        return <button key={id} type="button" disabled={!n} aria-pressed={group === id} onClick={() => change({ group: id })}><Message id={`stocks.kind.${id}`} /> {n}</button> })}</div>
        <select className="input" aria-label={t('stocks.sort.label')} value={sort} onChange={e => change({ sort: e.target.value as Kept['sort'] })}>{(['score', 'rise', 'fall'] as const).map(id => <option key={id} value={id}>{t(`stocks.sort.${id}`)}</option>)}</select></div>
    </section>
    {!rows.length && <p className="empty"><Message id="stocks.empty" /></p>}
    <div className="map-cards">{rows.slice(0, limit).map(s => { const move = s.changePercent == null ? null : s.changePercent / 100
      return <Link key={s.symbol} className="map-card card" to={'/ticker/' + s.symbol}>
        <div className="row spread"><span><b className="map-symbol">{s.symbol}</b>{held.has(s.symbol) && <i className="badge open"><Message id="stocks.held" /></i>}<small>{nameOf(s)}</small></span><span className="r"><b>{usd(s.close)}</b><small className={tone(move)}>{pct(move)}</small></span></div>
        <Area values={s.recentCloses} symbol={s.symbol} />
        <div className="map-grade"><Grade data={s} />{changed(s) && <small>{yesterday
          ? t('stocks.was', { grade: gradeName(s.prior!.grade) }) : t('stocks.wasOn', { date: day(changesSince), grade: gradeName(s.prior!.grade) })}</small>}</div>
        <CategoryStrip data={s} mini /></Link> })}</div>
    {rows.length > limit && <button type="button" className="btn btn-weak map-more" onClick={() => setLimit(limit + 24)}><Message id="stocks.more" vars={{ count: rows.length - limit }} /></button>}
  </>
}

export function Stocks() {
  const { data, error } = useLoad(load, []), [held, setHeld] = useState(new Set<string>())
  // 보유 표시는 곁들이는 값이라 못 받으면 없이 보여 준다
  useEffect(() => { if (tokens.access()) oa.account(true).then(a => setHeld(new Set(a.positions.map(p => p.symbol))), () => {}) }, [])
  return <div className="screen stocks-page"><title>OA · 종목 찾기</title>
    <div className="page-title row spread"><h1><Message id="nav.stocks" /></h1>{data && data !== 'empty' && <time>{data.publication.baseSession}</time>}</div>
    {error ? <p className="err" role="alert"><Message id="load.error" vars={{ message: error }} /></p> : data === 'empty' ? <p className="empty"><Message id="dashboard.empty" /></p>
      : data ? <Finder data={data} held={held} /> : <p className="muted"><Message id="load.pending" /></p>}
  </div>
}
