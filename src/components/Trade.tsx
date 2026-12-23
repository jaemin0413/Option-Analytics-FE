import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, oa, tokens } from '../api'
import { t } from '../copy'
import { cents, gain, kst, pct, quantity, tone, usd } from '../format'
import type { Account, Order, Quote } from '../types/api'
import { Message } from './Content'
import { newDraft, type Draft } from './draft'

const badge = { OPEN: 'open', FILLED: 'filled', CANCELLED: 'demo', REJECTED: 'rejected', EXPIRED: 'demo' } as const
const micro = (v: number) => Math.floor(v * 1e6 + 1e-6) / 1e6

// 목록 옆 작은 차트
export function Spark({ values }: { values?: number[] }) {
  if (!values || values.length < 2) return <span />
  const lo = Math.min(...values), hi = Math.max(...values), up = values.at(-1)! >= values[0]
  const points = values.map((v, i) => `${(i / (values.length - 1) * 100).toFixed(1)},${(30 - (v - lo) / (hi - lo || 1) * 28).toFixed(1)}`).join(' ')
  return <svg className="spark" viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label={t(up ? 'trade.spark.up' : 'trade.spark.down', { days: values.length })}>
    <polyline points={points} fill="none" stroke={up ? '#F04452' : '#3182F6'} strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>
}

export function OpenAccount({ onOpen }: { onOpen: () => void }) {
  const [cash, setCash] = useState('10000'), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false)
  const value = Math.round(Number(cash) * 100), ok = value >= 100 && value <= 1_000_000_000
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(null)
    try { await oa.openAccount(value); onOpen() } catch (x) {
      // 다른 탭에서 먼저 만들었으면 그 계좌를 보여 준다
      if (x instanceof ApiError && x.code === 'T001') onOpen()
      else setError((x as Error).message)
    } finally { setBusy(false) }
  }
  return <form className="card trade-order" onSubmit={submit}>
    <h2><Message id="trade.open" /></h2><p className="sub"><Message id="trade.open.note" /></p>
    <label className="field"><Message id="trade.open.cash" /><input className="input trade-amount" inputMode="decimal" autoComplete="off" value={cash} onChange={e => { if (/^\d*(\.\d{0,2})?$/.test(e.target.value)) setCash(e.target.value) }} /></label>
    <div className="chips trade-chips">{[10000, 50000, 100000].map(v => <button key={v} type="button" aria-pressed={cash === String(v)} onClick={() => setCash(String(v))}>${v.toLocaleString('en-US')}</button>)}</div>
    {!ok && <p className="err small"><Message id="trade.open.range" /></p>}{error && <p className="err" role="alert">{error}</p>}
    <button className="btn" disabled={!ok || busy}><Message id="trade.open.submit" /></button></form>
}

// symbol을 주면 그 종목 화면이라 종목 이름을 뺀다
export function OrderList({ orders, onChange, symbol }: { orders: Order[]; onChange: () => void; symbol?: string }) {
  const [note, setNote] = useState<string | null>(null), [busy, setBusy] = useState<string | null>(null)
  async function cancel(x: Order) {
    setBusy(x.clientOrderId)
    try { await oa.cancelOrder(x.clientOrderId); setNote(t('trade.cancelled', { symbol: x.symbol })) }
    catch (e) { setNote(e instanceof ApiError && e.code === 'T007' ? t('trade.cancelLate') : (e as Error).message) }
    finally { setBusy(null) }
    onChange()
  }
  return <>{note && <p className="notice" role="status">{note}</p>}<div className="order-list">{orders.map(x => <div className="order-row" key={x.clientOrderId}>
    <span>{!symbol && <Link to={'/ticker/' + x.symbol}><b>{x.symbol}</b></Link>} <b className={x.side === 'BUY' ? 'up' : 'down'}>{t(`trade.side.${x.side}`)}</b><small>{kst(x.acceptedAt)}</small></span>
    <span>{x.amountCents != null ? cents(x.amountCents) : quantity(x.quantity ?? 0)}{x.fillPrice != null && x.fillQuantity != null && <small><Message id="trade.filled" vars={{ price: usd(x.fillPrice), quantity: quantity(x.fillQuantity) }} /></small>}{x.rejectReason && <small>{t(`trade.reject.${x.rejectReason}`)}</small>}</span>
    <span className="row"><span className={'badge ' + badge[x.status]}>{t(`trade.status.${x.status}`)}</span>{x.status === 'OPEN' && <button type="button" className="btn btn-weak" disabled={busy === x.clientOrderId} aria-label={t('trade.cancel.label', { symbol: x.symbol })} onClick={() => cancel(x)}><Message id="trade.cancel" /></button>}</span>
  </div>)}</div></>
}

// 종목 화면의 주문 칸. account: undefined는 불러오는 중, null은 계좌 없음.
// draft는 부모가 들고 있어 모바일 주문창을 닫았다 열어도 같은 주문 번호가 남는다
export function OrderPanel({ symbol, quote, account, orders, error, draft, setDraft, onChange }: {
  symbol: string; quote: Quote | null; account: Account | null | undefined; orders: Order[]; error: string | null; draft: Draft; setDraft: (d: Draft) => void; onChange: () => void }) {
  const [busy, setBusy] = useState(false), [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const refresh = <button type="button" className="plain-action" onClick={onChange}><Message id="trade.refresh" /></button>
  if (!tokens.access()) return <section className="card trade-order"><h2><Message id="nav.trading" /></h2><p className="sub"><Message id="trade.guest" /></p>
    <Link className="btn" to={'/login?next=' + encodeURIComponent('/ticker/' + symbol)}><Message id="trade.guest.login" /></Link></section>
  if (account === undefined) return <section className="card trade-order"><h2><Message id="nav.trading" /></h2>{error ? <><p className="err"><Message id="load.error" vars={{ message: error }} /></p>{refresh}</> : <p className="muted"><Message id="load.pending" /></p>}</section>
  if (account === null) return <OpenAccount onOpen={onChange} />

  const { side, text } = draft, buy = side === 'BUY', held = account.positions.find(p => p.symbol === symbol), price = quote?.delayedPrice ?? null
  const free = held ? micro(held.quantity - held.reservedQuantity) : 0, value = Number(text), waiting = orders.filter(x => x.symbol === symbol && x.status === 'OPEN')
  // 이미 눌린 칩을 다시 눌러 주문 번호가 바뀌면, 결과를 모르는 주문이 두 번 들어갈 수 있다
  const edit = (next: Draft) => { if (next.side === side && next.text === text) return; setDraft(next); setResult(null) }
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setResult(null)
    try {
      const x = await oa.placeOrder({ clientOrderId: draft.id, symbol, side, ...(buy ? { amountCents: Math.round(value * 100) } : { quantity: value }) })
      setDraft(newDraft(side))
      setResult(x.rejectReason ? { ok: false, text: t('trade.rejected', { reason: t(`trade.reject.${x.rejectReason}`) }) } : { ok: true, text: t('trade.accepted', { side: t(`trade.side.${side}`) }) })
      onChange()
    } catch (x) {
      // 답을 못 받았거나(연결 끊김·서버 오류) 접수 시간 초과면 주문이 들어갔는지 모른다
      const unknown = x instanceof ApiError && (x.status === 0 || x.status >= 500)
      if (unknown) setDraft({ ...draft, retry: true })
      setResult({ ok: false, text: unknown ? t('trade.unknown') : (x as Error).message })
    } finally { setBusy(false) }
  }
  return <section className="card trade-order" aria-label={t('trade.label')}>
    <div className="row spread"><h2><Message id="nav.trading" /></h2><Link className="small" to="/trading"><Message id="trade.account" /></Link></div>
    {error && <p className="err small"><Message id="load.error" vars={{ message: error }} /></p>}
    {held && <div className="held"><span><Message id="trade.held" vars={{ quantity: quantity(held.quantity) }} /><small><Message id="trade.average" vars={{ price: usd(held.avgCostPrice) }} /></small></span><b className={tone(held.unrealizedPnlCents)}>{gain(held.unrealizedPnlCents)}<small className={tone(held.unrealizedPnlCents)}>{pct(held.returnRate)}</small></b></div>}
    <div className="direction-choices trade-side">{(['BUY', 'SELL'] as const).map(id => <button key={id} type="button" className={id === 'BUY' ? 'buy' : 'sell'} aria-pressed={side === id} onClick={() => edit(newDraft(id))}>{t(`trade.side.${id}`)}</button>)}</div>
    <form className="trade-form" onSubmit={submit}>
      <label className="field"><Message id={buy ? 'trade.amount' : 'trade.quantity'} /><input className="input trade-amount" inputMode="decimal" autoComplete="off" placeholder="0" value={text} disabled={busy}
        onChange={e => { if ((buy ? /^\d*(\.\d{0,2})?$/ : /^\d*(\.\d{0,6})?$/).test(e.target.value)) edit(newDraft(side, e.target.value)) }} /></label>
      <div className="chips trade-chips">{buy ? [500, 1000, 5000].map(v => <button key={v} type="button" disabled={busy} aria-pressed={text === String(v)} onClick={() => edit(newDraft(side, String(v)))}>${v.toLocaleString('en-US')}</button>)
        : ([[4, 'trade.quarter'], [2, 'trade.half'], [1, 'trade.whole']] as const).map(([n, label]) => { const v = micro(free / n).toFixed(6).replace(/\.?0+$/, ''); return <button key={n} type="button" disabled={!free || busy} aria-pressed={!!free && text === v} onClick={() => edit(newDraft(side, v))}><Message id={label} /></button> })}</div>
      <dl className="risk-list"><div><dt><Message id={buy ? 'trade.cash' : 'trade.sellable'} /></dt><dd>{buy ? cents(account.cashAvailableCents) : quantity(free)}</dd></div>
        <div><dt><Message id={buy ? 'trade.expectQuantity' : 'trade.expectAmount'} /></dt><dd>{!value || !price ? '—' : t('trade.about', { value: buy ? quantity(micro(value / price)) : usd(value * price) })}</dd></div></dl>
      {quote?.halted ? <span className="badge warning"><Message id="trade.halted" /></span>
        : quote?.estimatedFillBarAt && quote.estimatedConfirmAt && <p className="small"><Message id="trade.estimate" vars={{ fill: kst(quote.estimatedFillBarAt), confirm: kst(quote.estimatedConfirmAt) }} /></p>}
      <button className={'btn ' + (buy ? 'buy' : 'sell')} disabled={busy || !(buy ? value >= 1 : value > 0)}>{draft.retry ? <Message id="trade.retry" /> : <Message id="trade.submit" vars={{ symbol, side: t(`trade.side.${side}`) }} />}</button>
    </form>
    {result && <p className={'notice' + (result.ok ? '' : ' bad')} role="status">{result.text}</p>}
    {/* 마지막 대기 주문을 취소해도 안내가 남도록 목록은 떼지 않는다 */}
    <div>{waiting.length > 0 && <div className="row spread"><h3><Message id="trade.waiting" /></h3>{refresh}</div>}<OrderList orders={waiting} onChange={onChange} symbol={symbol} /></div>
  </section>
}
