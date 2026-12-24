import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError, oa, tokens } from '../api'
import { Summary, Categories } from '../components/Assessment'
import { TechnicalChart } from '../components/TechnicalChart'
import { IntradayChart } from '../components/IntradayChart'
import { OrderPanel } from '../components/Trade'
import { newDraft } from '../components/draft'
import { Heading, Message } from '../components/Content'
import { useLoad } from '../useLoad'
import { gain, kst, pct, tone, usd } from '../format'
import { t } from '../copy'
import { nameOf } from '../ta/labels'
import { monthDay, optionsState } from '../ta/presentation'
import { defaultIndicator, type ChartView } from '../ta/rules'
import type { Account, CategoryId, IndicatorId, Order, OrderSide, Quote, TickerDetail } from '../types/api'

const NONE: ChartView = { lens: null, indicator: null }
// 문자열은 분봉(로그인), 숫자는 일봉 개수
const RANGES = ['1D', '5D', 63, 126, 260] as const
type Range = typeof RANGES[number]
// 종목을 옮겨 다녀도 보던 차트 모양과 최근 본 종목을 기억한다
let kept: { range: Range; kind: 'candle' | 'line' } = { range: 126, kind: 'candle' }
let recent: string[] = []

function useTrading(symbol: string) {
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<{ quote: Quote | null; account: Account | null | undefined; orders: Order[] }>({ quote: null, account: undefined, orders: [] })
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!tokens.access()) return
    let alive = true
    // 계좌가 없는 것(T002)은 고장이 아니다
    const none = (e: unknown) => { if (e instanceof ApiError && e.code === 'T002') return null; throw e }
    // 다시 받기에 실패하면 마지막으로 받은 값을 남기고 오류만 알린다
    Promise.all([oa.quote(symbol), oa.account().catch(none), oa.orders().catch(none)]).then(
      ([quote, account, orders]) => { if (alive) { setState({ quote, account, orders: orders ?? [] }); setError(null) } },
      (e: Error) => { if (alive) setError(e.message) })
    return () => { alive = false }
  }, [symbol, version])
  // 대기 주문이 있으면 체결됐는지 다시 본다
  const waiting = state.orders.some(o => o.symbol === symbol && o.status === 'OPEN')
  useEffect(() => { if (!waiting) return; const timer = setInterval(() => setVersion(v => v + 1), 30_000); return () => clearInterval(timer) }, [waiting])
  return { ...state, error, reload: () => setVersion(v => v + 1) }
}

function Detail({ symbol, data }: { symbol: string; data: TickerDetail }) {
  const [view, setView] = useState<ChartView>(NONE)
  // 주문 입력은 여기서 들고 있어 모바일 주문창을 닫았다 열어도 같은 주문 번호가 남는다
  const [look, setLook] = useState(kept), [draft, setDraft] = useState(() => newDraft('BUY')), [sheet, setSheet] = useState(false)
  const { quote, account, orders, error, reload } = useTrading(data.analysis.symbol), guest = !tokens.access()
  const change = (next: Partial<typeof kept>) => { kept = { ...look, ...next }; setLook(kept) }
  const [seen] = useState(() => recent.filter(s => s !== data.analysis.symbol))
  useEffect(() => { recent = [data.analysis.symbol, ...recent.filter(s => s !== data.analysis.symbol)].slice(0, 6) }, [data.analysis.symbol])
  const range: Range = guest && typeof look.range === 'string' ? 126 : look.range
  // 차트는 상세와 따로 받는다(계약 6). 상세는 먼저 그리고 차트 칸만 기다린다
  const chart = useLoad(() => oa.chart(symbol).catch(e => e instanceof ApiError && e.status === 404 ? { bars: [] } as never : Promise.reject(e)), [symbol])
  const { analysis: a, options: o } = data, lens = view.lens, optionState = optionsState(o)
  // 지표는 일봉 차트에만 그려지니 분봉을 보던 중이면 6달로 돌린다
  function selectLens(id: CategoryId) { if (typeof range === 'string') change({ range: 126 }); setView(lens === id ? NONE : { lens: id, indicator: defaultIndicator[id] }) }
  function selectIndicator(lens: CategoryId, indicator: IndicatorId) {
    if (typeof range === 'string') change({ range: 126 })
    setView(view.lens === lens && view.indicator === indicator ? { lens, indicator: defaultIndicator[lens] } : { lens, indicator })
    if (window.innerWidth < 1000) document.getElementById('technical-chart')?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  const summary = <Summary data={a} target={data.publication.targetSession5} active={lens} onLens={selectLens} />
  const heldSymbols = account?.positions.map(p => p.symbol) ?? [], price = quote?.delayedPrice ?? null
  // 분봉 시각이 없는 값(일봉 종가)은 지연 시세 표시를 붙이지 않는다
  const delayed = quote?.barAt && price != null && a.close ? { at: quote.barAt, moved: price - a.close, rate: (price - a.close) / a.close } : null
  const strip = [['ticker.strip.held', heldSymbols], ['ticker.strip.recent', seen.filter(s => !heldSymbols.includes(s))]] as const
  const toolbar = <><div className="seg period-control">{RANGES.filter(r => !guest || typeof r === 'number').map(value => <button key={value} aria-pressed={range === value} onClick={() => { change({ range: value }); if (typeof value === 'string') setView(NONE) }}>{t(`ticker.range.${value}`)}</button>)}</div>
    <div className="seg">{(['candle', 'line'] as const).map(value => <button key={value} aria-pressed={look.kind === value} onClick={() => change({ kind: value })}>{t(`ticker.kind.${value}`)}</button>)}</div></>
  const panel = <OrderPanel symbol={a.symbol} quote={quote} account={account} orders={orders} error={error} draft={draft} setDraft={setDraft} onChange={reload} />
  const openSheet = (side: OrderSide) => { if (draft.side !== side) setDraft(newDraft(side)); setSheet(true) }
  return <div className="screen ticker-page"><title>{a.symbol + ' · OA'}</title>
    {strip.some(([, list]) => list.length) && <nav className="symbol-strip" aria-label={t('ticker.strip.label')}>{strip.map(([label, list]) => list.length > 0 && <span key={label}><small>{t(label)}</small>{list.map(s => <Link key={s} to={'/ticker/' + s} aria-current={s === a.symbol ? 'page' : undefined}>{s}</Link>)}</span>)}</nav>}
    <div className="row spread ticker-title"><div><h1>{a.symbol} <span className="muted">{nameOf(a)}</span></h1><span className="small">{data.publication.baseSession}</span></div>
      <div className="r"><strong className="big">{usd(price ?? a.close)}</strong>{delayed && <div className="small"><b className={tone(delayed.moved)}>{gain(Math.round(delayed.moved * 100))} ({pct(delayed.rate)})</b> · <Message id="ticker.delayed" vars={{ time: kst(delayed.at) }} /></div>}</div></div>
    <div className="ticker-layout"><div className="ticker-summary card">{summary}</div>
      <div className="ticker-chart">{typeof range === 'string' ? <IntradayChart symbol={a.symbol} days={range === '1D' ? 1 : 5} kind={look.kind} previousClose={a.close} baseSession={data.publication.baseSession} toolbar={toolbar} /> : chart.data?.bars.length
        ? <TechnicalChart data={chart.data} detail={data} view={view} onIndicator={selectIndicator} clearLens={() => setView(NONE)} period={range} kind={look.kind} toolbar={toolbar} />
        : <div className="card">{chart.error ? <p className="err"><Message id="load.error" vars={{ message: chart.error }} /></p> : <p className="muted"><Message id={chart.data ? 'chart.empty' : 'load.pending'} /></p>}</div>}</div>
      <aside className="ticker-aside">{panel}<div className="card">{summary}</div><Categories data={data} view={view} onLens={selectLens} onIndicator={selectIndicator} /></aside>
      <div className="mobile-categories"><Categories data={data} view={view} onLens={selectLens} onIndicator={selectIndicator} /></div>
      <div className="ticker-options"><details><summary><Message id="options.detail" /></summary><Heading title={<Message id="options.detail" />} tip="options" />
        {o ? <>{optionState === 'noWeekly' ? <p className="empty"><Message id="options.noWeekly" /></p> : <>
          {optionState === 'monthly' && <p className="small"><Message id="options.monthly" vars={{ date: monthDay(o.strikesExpiry) }} /> · <Message id="options.unscored" /></p>}
          <div className="option-tiles">{([
          ['options.put', usd(o.put)], ['options.pain', usd(o.pain)], ['options.call', usd(o.call)],
          ['options.regime', <Message id={o.gex == null ? 'indicator.missing' : o.gex >= 0 ? 'options.positive' : 'options.negative'} />],
        ] as const).map(([label, value]) => <div className="card" key={label}><Message id={label} /><b>{value}</b></div>)}</div></>}
          <p className="small"><Message id="options.secondary" vars={{ pcr: o.pcrRank ?? '—', iv: o.ivRank ?? '—' }} /></p></>
          : <p className="empty"><Message id="options.missing" /></p>}
      </details></div>
    </div><div className="inline-actions"><Link className="action-link" to={`/hit-rates?group=${a.group}&from=${a.symbol}`}><Message id="action.verify" /></Link></div>
    <div className="trade-bar">{(['SELL', 'BUY'] as const).map(side => <button key={side} type="button" className={'btn ' + (side === 'BUY' ? 'buy' : 'sell')} onClick={() => openSheet(side)}>{t(`trade.side.${side}`)}</button>)}</div>
    {sheet && <div className="trade-sheet" role="dialog" aria-modal="true" aria-label={t('trade.sheet.label')} onClick={e => { if (e.target === e.currentTarget) setSheet(false) }} onKeyDown={e => { if (e.key === 'Escape') setSheet(false) }}>
      <div><button type="button" className="plain-action" autoFocus onClick={() => setSheet(false)}><Message id="trade.sheet.close" /></button>{panel}</div></div>}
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
