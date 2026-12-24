import { signed } from '../format'
import { t } from '../copy'
import type { CategoryId, Group, Indicator, IndicatorId, Judged, Score, TickerDetail } from '../types/api'
import { categoryOf, thresholds, type ChartView } from '../ta/rules'
import { calibration, monthDay, monthlyReference, optionsState, reasonValue, scorePosition, side, strongest, valueText } from '../ta/presentation'
import { copyId, indicatorName } from '../ta/labels'
import { Heading, Message, Tip } from './Content'

const arrow = (value: number | null) => value == null ? '—' : value > 0 ? '▲' : value < 0 ? '▼' : '·'
// 이유 한 줄에 붙일 상태어 계열: 같은 ▲라도 RSI는 과매도, 이동평균은 정배열이라서
const stateFamily: Partial<Record<string, 'osc' | 'vr' | 'contra' | 'level' | 'ma' | 'pull' | 'flow'>> = {
  obv:'flow', cmf:'flow', vwap:'flow', relativeVolume:'flow', rsi: 'osc', stochastic: 'osc', mfi: 'osc', bollinger: 'osc', vr: 'vr', pcr: 'contra', iv: 'contra', sentiment: 'contra',
  swing: 'level', walls: 'level', maxpain: 'pull', ma: 'ma',
}
const stateWord = (id: string, vote: number | null) =>
  t(`state.${stateFamily[id] ?? 'trend'}.${vote == null || vote === 0 ? 'flat' : vote > 0 ? 'up' : 'down'}` as Parameters<typeof t>[0])
export function Grade({ data, score = true }: { data: Pick<Judged, 'score' | 'grade'>; score?: boolean }) {
  return <span className={'grade ' + (['NEUTRAL','REFERENCE'].includes(data.grade) ? 'flat' : side(data.score))}><Message id={`grade.${copyId[data.grade]}`} />{score && <b>{signed(data.score, 1)}</b>}</span>
}
export function CategoryStrip({ data, active, onLens, mini = false }: { data: Pick<Judged, 'categories'>; active?: CategoryId | null; onLens?: (id: CategoryId) => void; mini?: boolean }) {
  return <div className={'category-strip' + (mini ? ' mini' : '')}>{data.categories.map(c => {
    const content = <><Message id={`cat.${c.id}`} /><b>{arrow(c.value)}</b></>
    const neutral = c.value == null || c.value === 0
    const step = Math.abs(c.value ?? 0) >= .75 ? 2 : Math.abs(c.value ?? 0) >= .4 ? 1 : 0
    const style = { backgroundColor: neutral ? '#FFFFFF' : (c.value! > 0 ? ['#FFEEEE','#FFD4D6','#FFB3B8'] : ['#E8F3FF','#C9E2FF','#90C2FF'])[step], boxShadow: neutral ? 'inset 0 0 0 1px #E5E8EB' : undefined }
    return onLens ? <button key={c.id} style={style} className={side(c.value ?? 0)} aria-pressed={active === c.id} onClick={() => onLens(c.id)}>{content}</button> : <span key={c.id} style={style} className={side(c.value ?? 0)} title={`${t(`cat.${c.id}`)} ${c.value == null ? '—' : signed(c.value, 2)}`}>{mini ? arrow(c.value) : content}</span>
  })}</div>
}
// target: publication.targetSession5(5거래일 뒤 세션). 없으면 날짜를 빼고 그린다
export function Summary({ data, target, active, onLens }: { data: Score & { group: Group }; target: string | null; active?: CategoryId | null; onLens?: (id: CategoryId) => void }) {
  const position = scorePosition(data), same = data.score >= 0 ? data.up : data.down
  const majority = Math.floor(data.valid / 2) + 1, official = data.grade !== 'REFERENCE'
  return <section className="assessment">
    <div className="score-line"><Grade data={data} />{target && <span className="target-date"><Message id="summary.target" vars={{date:`${Number(target.slice(5,7))}/${Number(target.slice(8,10))}`}} /></span>}<Tip topic="composite" vars={{ raw: signed(data.raw, 1), factor: data.factor, score: signed(data.score, 1), valid: data.valid }} />
      {data.valid < 8 && <span className="badge warning">{data.valid}/8</span>}{!official && <span className="badge warning"><Message id="reference" /></span>}
      {data.split && <span className="badge warning"><Message id="split" /></span>}{data.events.filter(e=>e!=='EARNINGS'||data.group==='STOCK').map(e=><span className="badge warning" key={e}><Message id={`event.${e==='JOBS'?'jobsWeek':copyId[e]}`} /></span>)}</div>
    <div className="score-scale" data-grade={data.grade} data-position={position ?? ''}>
      <div className="score-track">{(['strongDown','down','neutral','up','strongUp'] as const).map(id=><span key={id} title={t(`grade.${id}`)} />)}{position!=null&&<i className="score-dot" style={{left:`${position}%`}} />}</div>
      <div className="score-extents"><span>−100</span><span>+100</span></div>
      <p className="small"><Message id="score.counts" vars={{up:data.up,neutral:data.neutral,down:data.down,valid:data.valid}} /></p>
      {official && Math.abs(data.score)>=calibration.strong && same<majority && <p className="small score-majority"><Message id="score.majority" vars={{same,valid:data.valid,required:majority}} /></p>}
    </div>
    <CategoryStrip data={data} active={active} onLens={onLens} />
  </section>
}
function status(indicator: Indicator) {
  const v = indicator.value
  if (v == null) return 'indicator.missing' as const
  if (['rsi','stochastic','mfi'].includes(indicator.id)) return v >= (indicator.id === 'rsi' ? 70 : 80) ? 'indicator.overbought' as const : v <= (indicator.id === 'rsi' ? 30 : 20) ? 'indicator.oversold' as const : 'indicator.middle' as const
  return indicator.vote == null ? 'displayOnly' as const : indicator.vote > 0 ? 'indicator.up' as const : indicator.vote < 0 ? 'indicator.down' as const : 'indicator.middle' as const
}
export function Categories({ data, view, onLens, onIndicator }: { data: TickerDetail; view: ChartView; onLens: (id: CategoryId) => void; onIndicator: (lens:CategoryId,id:IndicatorId)=>void }) {
  const state = optionsState(data.options)
  return <section className="categories"><Heading title={<Message id="categories" />} tip="categories" />{data.analysis.categories.map(c => {
    const category = { ...c, indicators: data.indicators.filter(i => categoryOf[i.id] === c.id) }
    const reason = strongest(category)
    // 옵션은 있는데 이번 주 만기가 없어 점수가 옵션 포지션을 비운 경우
    const noWeekly = category.id === 'positioning' && (state === 'monthly' || state === 'noWeekly') && category.indicators.every(i => i.value == null)
    return <div className="category card" key={category.id}>
      <button className="category-lens" aria-pressed={view.lens === category.id} onClick={() => onLens(category.id)}>
        <span><b><Message id={`cat.${category.id}`} /></b><small><Message id={`cat.${category.id}.sub`} /></small></span>
        <span className="category-meter" title={category.value == null ? '—' : signed(category.value, 2)}><i className={side(category.value ?? 0)} style={{ width: Math.abs(category.value ?? 0) * 50 + '%', left: (category.value ?? 0) < 0 ? (50 + (category.value ?? 0) * 50) + '%' : '50%' }} /></span>
        <b className={side(category.value ?? 0)} title={category.value == null ? '—' : signed(category.value, 2)}>{arrow(category.value)}</b>
        <span className="category-reason" data-vote={reason?.vote ?? ''} data-category-value={category.value ?? ''}>{reason && reason.id !== 'atr' && reason.id !== 'rv' ? <><span>{t(`indicatorName.${reason.id}`)} · </span><Message id={`reason.${reason.id}`} vars={{ value: valueText(reason, reasonValue(reason)), name: t(reason.id==='highlow'?(reason.vote!<0?'level.low52':'level.high52'):reason.id==='walls'?(reason.vote!<0?'options.call':'options.put'):reason.vote!<0?'level.resistance':'level.support'), state: stateWord(reason.id, reason.vote), direction: arrow(reason.vote), position: t(reason.id==='obv'?(reason.vote!>0?'position.aboveMean':'position.belowMean'):reason.vote!>0?'position.belowBand':reason.vote!<0?'position.aboveBand':'position.insideBand') }} /></> : !noWeekly ? <Message id="indicator.missing" /> : state === 'noWeekly' ? <Message id="options.noWeekly" />
          : <><Message id="options.monthly" vars={{ date: monthDay(data.options?.strikesExpiry) }} /> <span className="badge warning"><Message id="options.unscored" /></span></>}</span>
      </button>
      <details><summary className="indicator-expand"><Message id="category.expand" /></summary><div className="indicator-list">{category.indicators.map(indicator => { const reference = indicator.value == null ? monthlyReference(data.options, indicator.id) : null; return <div className="indicator-row" key={indicator.id}>
        <button className="indicator-select" data-indicator={indicator.id} aria-pressed={view.lens===category.id&&view.indicator===indicator.id} onClick={()=>onIndicator(category.id,indicator.id)}>
          <span>{indicatorName(indicator.id)} <b title={reference ?? String(indicator.value ?? '—')}>{reference ?? valueText(indicator)}</b></span><span className={side(indicator.vote ?? 0)}>{reference ? <Message id="options.unscored" /> : <><Message id={noWeekly && state === 'noWeekly' ? 'options.noWeekly' : status(indicator)} /> {arrow(indicator.vote)}</>}</span>
          {view.lens===category.id&&view.indicator===indicator.id&&<small><Message id="chart.selected" /></small>}
        </button>
        <Tip topic={!reference ? indicator.id : indicator.id === 'walls' ? 'wallsMonthly' : 'maxpainMonthly'} />
        {['rsi','stochastic','mfi'].includes(indicator.id) && indicator.value != null && <div className="range-meter" style={{background:`linear-gradient(90deg,#E8F3FF ${thresholds[indicator.id]![0]}%,#F9FAFB ${thresholds[indicator.id]![0]}%,#F9FAFB ${thresholds[indicator.id]![1]}%,#FFEEEE ${thresholds[indicator.id]![1]}%)`}}>{thresholds[indicator.id]!.map(v=><span key={v} style={{left:`${v}%`}}>{v}</span>)}<i style={{ left: `${Math.max(0,Math.min(100,indicator.value))}%` }} /></div>}
      </div> })}</div></details>
    </div>
  })}</section>
}
