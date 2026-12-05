import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, oa } from '../api'
import { CategoryStrip, Grade, Summary } from '../components/Assessment'
import { Heading, Message } from '../components/Content'
import { t } from '../copy'
import { day, num, previousWeekday, signed, usd } from '../format'
import { copyId, nameOf } from '../ta/labels'
import { changedCategories } from '../ta/presentation'
import { useLoad } from '../useLoad'
import type { Dashboard as Data, Group, Result, RiskId, RiskReferenceId, RiskStage } from '../types/api'

// 공개 발표가 하나도 없으면(404 M001) 고장이 아니라 빈 상태다
const load = () => oa.dashboard().catch((e: unknown) => {
  if (e instanceof ApiError && e.code === 'M001') return 'empty' as const
  throw e
})

// 위험도 값 단위는 id로 정해진다(API.md 1절). 표기는 목업 risk.ts의 text와 같다
const bp = (value: number) => num(value, 0) + 'bp'
const riskText: Record<RiskId | RiskReferenceId, (value: number) => string> = {
  vix: v => num(v), term: v => num(v), vvix: v => num(v, 1), hyLevel: bp, hyChange: v => signed(v, 0) + 'bp',
  ccc: bp, ig: bp, skew: v => num(v, 1), vix9d: v => num(v), t10y3m: v => signed(v) + '%p', t10y2y: v => signed(v) + '%p',
  nfci: v => signed(v), stlfsi: v => signed(v), dollar: v => num(v, 1), pcr: v => num(v),
}
const stageText = (stage: RiskStage | null | undefined) => stage == null ? t('risk.missing') : t(`risk.stage.${stage}`)

const kstTime = (instant: string) =>
  new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(instant))
const outcomeCopy = (outcome: Result['outcome']) => t(`outcome.${outcome.toLowerCase() as Lowercase<Result['outcome']>}`)

export function Dashboard() {
  const { data, error } = useLoad(load, [])
  if (data && data !== 'empty' && data.indices.length) return <Market data={data} />
  return <div className="screen dashboard">
    <title>OA · 오늘 시장</title>
    <div className="page-title row spread"><h1><Message id="page.dashboard" /></h1></div>
    {error ? <p className="err"><Message id="load.error" vars={{ message: error }} /></p> : data ? <p className="empty"><Message id="dashboard.empty" /></p> : <p className="muted"><Message id="load.pending" /></p>}
  </div>
}

function Market({ data }: { data: Data }) {
  const [group, setGroup] = useState<'all' | (typeof copyId)[Group]>('all')
  const [all, setAll] = useState(false)
  const { publication, risk, sentiment, breadth } = data
  const spy = data.indices[0]
  // 장 마감 뒤 다음 발표 전까지만 채점 결과가 지금 발표보다 앞서 있다
  const results = data.results.filter(r => r.targetSession > publication.baseSession)
  const filtered = data.changes.filter(c => group === 'all' || copyId[c.group] === group)
  return <div className="screen dashboard">
    <title>OA · 오늘 시장</title>
    <div className="page-title row spread"><h1><Message id="page.dashboard" /></h1><time>{publication.baseSession}</time></div>
    {results.length > 0 && <section className="result-card"><Heading title={<Message id="result.title" />} tip="results" />
      <div className="result-grid">{results.map(r => <article className="card" key={r.horizon}><Message id={r.horizon === 1 ? 'result.one' : 'result.five'} />
        <b>SPY <Message id="result.judgment" vars={{ when: t(r.horizon === 1 ? 'result.yesterday' : 'result.fiveAgo'), grade: t(`grade.${copyId[r.grade]}`), score: signed(r.score, 1), change: signed(r.actualReturn), outcome: outcomeCopy(r.outcome) }} /></b>
        <small>{r.baseSession} → {r.targetSession.slice(5)}</small></article>)}</div>
      {publication.nextPublishAt && <p className="small"><Message id="result.next" vars={{ time: kstTime(publication.nextPublishAt) }} /></p>}</section>}
    <section className="card market-hero"><Summary data={spy} target={publication.targetSession5} /><div className="summary-actions">
      <Link className="btn btn-weak" to={'/ticker/' + spy.symbol}><Message id="action.ticker" vars={{ symbol: spy.symbol }} /></Link>
      <Link className="btn" to={'/journal?symbol=' + spy.symbol}><Message id="action.journal" /></Link></div></section>
    <section className="index-grid">{data.indices.map(item => <Link className="card index-card" key={item.symbol} to={'/ticker/' + item.symbol}>
      <div className="row spread"><b>{item.symbol}</b><span className="small">{nameOf(item)}</span></div><strong className="index-price">{usd(item.close)}</strong><Grade data={item} /><CategoryStrip data={item} mini />
    </Link>)}</section>
    <section className="changes-section"><Heading title={<Message id="changes" />} tip="changes" />
      <p className="small"><Message id="changes.hint" /></p>
      {/* 하루가 빠지면 그 앞 발표와 비교된다(API.md 정한 것 24) */}
      {data.changesSince && data.changesSince !== previousWeekday(publication.baseSession) && <p className="small"><Message id="changes.since" vars={{ date: day(data.changesSince) }} /></p>}
      <div className="chips">{(['all', 'index', 'sector', 'stock', 'etf'] as const).map(id => <button key={id} type="button" aria-pressed={group === id} onClick={() => { setGroup(id); setAll(false) }}><Message id={`group.${id}`} /></button>)}</div>
      {!filtered.length && <p className="empty"><Message id="changes.empty" /></p>}
      {(all ? filtered : filtered.slice(0, 5)).map(item => <Link className="change-row card" key={item.symbol} to={'/ticker/' + item.symbol}>
        <span><b>{item.symbol}</b><small>{nameOf(item)}</small></span><span className="grade-change"><Grade data={item.prior} score={false} /> → <Grade data={item.current} score={false} /></span><span className="change-reason">{changedCategories(item.current, item.prior).map(c => t(`cat.${c.id}`)).join(' · ')}</span><span aria-hidden="true">›</span>
      </Link>)}
      {filtered.length > 5 && <button className="plain-action" type="button" onClick={() => setAll(!all)}><Message id={all ? 'action.less' : 'action.all'} vars={{ count: filtered.length }} /></button>}
    </section>
    <div className="context-grid"><section className="card risk-card"><Heading title={<Message id="risk" />} tip="risk" />
      {/* 단계는 백엔드 값 그대로. 프론트에서 다시 계산하지 않는다 */}
      <b className="big">{stageText(risk.stage)}</b>
      {risk.score != null && <div className="risk-bar" role="img" aria-label={t('risk.meter', { score: risk.score.toFixed(2) })}><i style={{ left: risk.score / 3 * 100 + '%' }} /></div>}
      {(['volatility', 'credit'] as const).map(id => <div className="row spread risk-group" key={id}><Message id={`risk.group.${id}`} /><b>{stageText(risk.groups[id]?.stage)}</b></div>)}
      <details><summary><Message id="action.risk" /></summary>
        <dl className="risk-list">{risk.indicators.map(row => <div key={row.id}><dt>{t(`riskName.${row.id}`)}</dt><dd>{row.stage == null || row.value == null ? t('risk.missing') : `${riskText[row.id](row.value)} · ${stageText(row.stage)}`}</dd></div>)}</dl>
        <p className="small"><Message id="risk.reference" /></p>
        <dl className="risk-list reference">{risk.reference.map(row => <div key={row.id}><dt>{t(`riskName.${row.id}`)}</dt><dd>{row.value == null ? t('risk.missing') : riskText[row.id](row.value)}{row.date && row.date !== risk.date && ` (${day(row.date)})`}</dd></div>)}</dl>
        <p className="small"><Message id="risk.source" vars={{ date: day(risk.date), version: risk.version }} /></p>
      </details></section>
      <section className="card"><Heading title={<Message id="sentiment" />} tip="sentiment" />{sentiment ? <>
        <div className="row"><b className="big">{sentiment.value.toFixed(2)}<span className="small"> /100</span></b><Message id={`sentiment.${copyId[sentiment.rating]}`} /></div>
        <div className="sentiment-bar"><i style={{ left: sentiment.value + '%' }} /></div><details><summary><Message id="action.sentiment" /></summary><Message id="sentiment.source" vars={{ date: sentiment.date }} /></details>
      </> : <b className="big"><Message id="indicator.missing" /></b>}</section>
      <section className="card"><Heading title={<Message id="breadth" />} tip="breadth" /><b className="big">{breadth ? breadth.value.toFixed(0) + '%' : <Message id="indicator.missing" />}</b></section>
      <section className="card"><Heading title={<Message id="calendar" />} tip="event" />{data.events.map(e => <div className="calendar-row" key={e.date + e.type}><time>{day(e.date)}</time><Message id={`event.${copyId[e.type]}`} /></div>)}</section></div>
    <section className="sector-section"><Heading title={<Message id="sectors" />} tip="sectors" /><div className="sector-strip">{data.sectors.map(item => <Link key={item.symbol} className={'card ' + (item.grade === 'NEUTRAL' || item.grade === 'REFERENCE' ? '' : item.score > 0 ? 'positive' : 'negative')} to={'/ticker/' + item.symbol}>
      <b>{item.symbol}</b><span>{nameOf(item)}</span><strong>{signed(item.score, 1)}</strong></Link>)}</div></section>
  </div>
}
