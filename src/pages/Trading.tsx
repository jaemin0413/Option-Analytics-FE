import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, oa, tokens } from '../api'
import { Message } from '../components/Content'
import { OpenAccount, OrderList, Spark } from '../components/Trade'
import { cents, gain, pct, quantity, tone, usd } from '../format'
import { nameOf } from '../ta/labels'
import { useLoad } from '../useLoad'

const load = async () => {
  if (!tokens.access()) return 'guest' as const
  try {
    // 이름과 작은 차트는 곁들이는 값이라 못 받아도 계좌는 보여 준다
    const [account, orders, report, items] = await Promise.all([oa.account(), oa.orders(), oa.signalReport(), oa.screener().then(s => s.items, () => [])])
    return { account, orders, sum: report.summary, stocks: new Map(items.map(s => [s.symbol, s])) }
  } catch (e) {
    if (e instanceof ApiError && e.code === 'T002') return 'new' as const
    throw e
  }
}

export function Trading() {
  const [version, setVersion] = useState(0), [all, setAll] = useState(false)
  const { data, error } = useLoad(load, [version])
  const reload = () => setVersion(v => v + 1)
  // 새로고침하는 동안 앞 화면을 남겨 둔다
  const [last, setLast] = useState<typeof data>(null)
  if (data && data !== last) setLast(data)
  const view = data ?? last, account = view !== null && typeof view === 'object' ? view.account : null
  const head = <><title>OA · 모의투자</title><div className="page-title row spread"><h1><Message id="nav.trading" /></h1>{(account || error) && <button type="button" className="plain-action" onClick={reload}><Message id="trade.refresh" /></button>}</div>
    {error && <p className="err" role="alert"><Message id="load.error" vars={{ message: error }} /></p>}</>
  if (!view) return <div className="screen">{head}{!error && <p className="muted"><Message id="load.pending" /></p>}</div>
  if (view === 'guest') return <div className="screen">{head}<section className="card trade-start"><h2><Message id="trading.guest" /></h2><p className="sub"><Message id="trading.guest.note" /></p><Link className="btn" to="/login?next=%2Ftrading"><Message id="action.login" /></Link></section></div>
  if (view === 'new') return <div className="screen">{head}<div className="trade-start"><OpenAccount onOpen={reload} /></div></div>
  const { orders, sum, stocks } = view, { positions, ...total } = view.account
  const sorted = [...positions].sort((a, b) => (b.marketValueCents ?? 0) - (a.marketValueCents ?? 0))
  return <div className="screen trading-page">{head}
    <section className="card account-card">
      <div className="account-total"><span className="small"><Message id="trading.total" /></span><strong className={tone(sum.totalPnlCents)}>{gain(sum.totalPnlCents)} <span>{pct(sum.returnRate)}</span></strong>
        <span className="small"><Message id="trading.split" vars={{ held: gain(sum.unrealizedPnlCents), sold: gain(sum.realizedPnlCents) }} /></span></div>
      <dl><div><dt><Message id="trading.equity" /></dt><dd>{cents(total.totalEquityCents)}</dd></div><div><dt><Message id="trading.holdings" vars={{ count: positions.length }} /></dt><dd>{cents(total.totalMarketValueCents)}</dd></div>
        <div><dt><Message id="trade.cash" /></dt><dd>{cents(total.cashAvailableCents)}</dd></div><div><dt><Message id="trading.reserved" /></dt><dd>{cents(total.cashReservedCents)}</dd></div></dl>
    </section>
    <section className="changes-section"><h2><Message id="trading.positions" /></h2>
      {!positions.length && <div className="card"><p className="muted"><Message id="trading.positions.empty" /></p><Link className="btn btn-weak" to="/stocks"><Message id="trading.find" /></Link></div>}
      {sorted.map(p => { const stock = stocks.get(p.symbol)
        return <Link className="hold-row card" key={p.symbol} to={'/ticker/' + p.symbol}>
          <span><b>{p.symbol}</b><small>{nameOf(stock ?? { symbol: p.symbol, name: null })}</small></span><Spark values={stock?.recentCloses} />
          <span className="hold-qty">{quantity(p.quantity)}<small>{p.reservedQuantity ? <Message id="trading.selling" vars={{ quantity: quantity(p.reservedQuantity) }} /> : <Message id="trade.average" vars={{ price: usd(p.avgCostPrice) }} />}</small></span>
          <span className="hold-value">{cents(p.marketValueCents)}<small>{p.halted ? <Message id="trading.halted" /> : <Message id="trading.price" vars={{ price: usd(p.currentPrice) }} />}</small></span>
          <span className="r"><b className={tone(p.unrealizedPnlCents)}>{gain(p.unrealizedPnlCents)}</b><small className={tone(p.unrealizedPnlCents)}>{pct(p.returnRate)}</small></span><span aria-hidden="true">›</span></Link> })}
    </section>
    <section className="changes-section"><h2><Message id="trading.orders" /></h2>{orders.length ? <div className="card"><OrderList orders={all ? orders : orders.slice(0, 5)} onChange={reload} /></div> : <p className="empty"><Message id="trading.orders.empty" /></p>}
      {orders.length > 5 && <button type="button" className="plain-action" onClick={() => setAll(!all)}><Message id={all ? 'action.less' : 'trading.orders.all'} vars={{ count: orders.length }} /></button>}</section>
  </div>
}
