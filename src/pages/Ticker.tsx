import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, oa } from '../api'
import { Summary, Categories } from '../components/Assessment'
import { TechnicalChart } from '../components/TechnicalChart'
import { Heading, Message } from '../components/Content'
import { useLoad } from '../useLoad'
import { usd } from '../format'
import { nameOf } from '../ta/labels'
import { defaultIndicator, type ChartView } from '../ta/rules'
import type { CategoryId, IndicatorId, TickerDetail } from '../types/api'

const NONE: ChartView = { lens: null, indicator: null }

function Detail({ symbol, data }: { symbol: string; data: TickerDetail }) {
  const [view, setView] = useState<ChartView>(NONE)
  // 차트는 상세와 따로 받는다(계약 6). 상세는 먼저 그리고 차트 칸만 기다린다
  const chart = useLoad(() => oa.chart(symbol).catch(e => e instanceof ApiError && e.status === 404 ? { bars: [] } as never : Promise.reject(e)), [symbol])
  const { analysis: a, options: o } = data, lens = view.lens
  function selectLens(id: CategoryId) { setView(lens === id ? NONE : { lens: id, indicator: defaultIndicator[id] }) }
  function selectIndicator(lens: CategoryId, indicator: IndicatorId) {
    setView(view.lens === lens && view.indicator === indicator ? { lens, indicator: defaultIndicator[lens] } : { lens, indicator })
    if (window.innerWidth < 1000) document.getElementById('technical-chart')?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  const summary = <Summary data={a} target={data.publication.targetSession5} active={lens} onLens={selectLens} />
  return <div className="screen ticker-page"><title>{a.symbol} · OA</title>
    <div className="row spread ticker-title"><div><h1>{a.symbol} <span className="muted">{nameOf(a)}</span></h1><span className="small">{data.publication.baseSession}</span></div><strong className="big">{usd(a.close)}</strong></div>
    <div className="ticker-layout"><div className="ticker-summary card">{summary}</div>
      <div className="ticker-chart">{chart.data?.bars.length
        ? <TechnicalChart data={chart.data} detail={data} view={view} onIndicator={selectIndicator} clearLens={() => setView(NONE)} />
        : <div className="card">{chart.error ? <p className="err"><Message id="load.error" vars={{ message: chart.error }} /></p> : <p className="muted"><Message id={chart.data ? 'chart.empty' : 'load.pending'} /></p>}</div>}</div>
      <aside className="ticker-aside"><div className="card">{summary}</div><Categories data={data} view={view} onLens={selectLens} onIndicator={selectIndicator} /></aside>
      <div className="mobile-categories"><Categories data={data} view={view} onLens={selectLens} onIndicator={selectIndicator} /></div>
      <div className="ticker-options"><details><summary><Message id="options.detail" /></summary><Heading title={<Message id="options.detail" />} tip="options" />
        {o ? <><div className="option-tiles">{([
          ['options.put', usd(o.put)], ['options.pain', usd(o.pain)], ['options.call', usd(o.call)],
          ['options.regime', <Message id={o.gex == null ? 'indicator.missing' : o.gex >= 0 ? 'options.positive' : 'options.negative'} />],
        ] as const).map(([label, value]) => <div className="card" key={label}><Message id={label} /><b>{value}</b></div>)}</div>
          <p className="small"><Message id="options.secondary" vars={{ pcr: o.pcrRank ?? '—', iv: o.ivRank ?? '—' }} /></p></>
          : <p className="empty"><Message id="options.missing" /></p>}
      </details></div>
    </div><div className="inline-actions"><Link className="btn" to={'/journal?symbol=' + a.symbol}><Message id="action.journal" /></Link><Link className="action-link" to={`/hit-rates?group=${a.group}&from=${a.symbol}`}><Message id="action.verify" /></Link></div>
  </div>
}

export function Ticker() {
  const { symbol = '' } = useParams()
  // 404는 오류 문구 대신 안내 화면으로 보낸다. M001은 공개 발표가 아직 없는 것, 그 밖(M003)은 없는 종목
  const { data, error } = useLoad(() => oa.ticker(symbol).then(d => ({ d, empty: false })).catch(e => e instanceof ApiError && e.status === 404 ? { d: null, empty: e.code === 'M001' } : Promise.reject(e)), [symbol])
  if (error) return <section className="card"><h1>{symbol.toUpperCase()}</h1><p className="err"><Message id="load.error" vars={{ message: error }} /></p></section>
  if (!data) return <section className="card"><h1>{symbol.toUpperCase()}</h1><p className="muted"><Message id="load.pending" /></p></section>
  if (!data.d) return <section className="card"><h1>{symbol.toUpperCase()}</h1><Message id={data.empty ? 'dashboard.empty' : 'ticker.unknown'} /><Link to="/"><Message id="action.dashboard" /></Link></section>
  // key: 종목이 바뀌면 렌즈 선택도 처음으로
  return <Detail key={data.d.analysis.symbol} symbol={symbol} data={data.d} />
}
