import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError, oa, tokens } from '../api'
import { Heading, Message, Tip } from '../components/Content'
import { t } from '../copy'
import { marketOpenKst, signed } from '../format'
import { copyId } from '../ta/labels'
import { side } from '../ta/presentation'
import type { AppJudgment, Direction, JournalEntry } from '../types/api'

const DIRECTIONS: Direction[] = ['UP', 'DOWN', 'HOLD']
const MEMO_LIMIT = 500
const QUICK = ['SPY', 'QQQ', 'AAPL', 'NVDA']
// 실제 방향은 ±0.15% 안이면 보합(채점 기준과 같다)
const actual = (ret: number) => ret > 0.15 ? 'up' : ret < -0.15 ? 'down' : 'flat'
const md = (iso: string) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`

function Choice({ value }: { value: Direction }) { return <Message id={`choice.${copyId[value]}`} /> }
function outcomeId(hit: boolean | null, direction: Direction, ret: number | null) {
  return ret == null ? 'journal.score.pending' as const : direction === 'HOLD' ? 'outcome.abstained' as const : hit ? 'outcome.hit' as const : 'outcome.miss' as const
}

function Snapshot({ value, ret5 }: { value: AppJudgment; ret5?: number | null }) {
  return <details className="snapshot"><summary><Message id="journal.snapshot" /></summary>
    <div className="row small"><b><Message id={`grade.${copyId[value.grade]}`} /> {signed(value.score, 1)}</b>
      <Tip topic="snapshot" vars={{ raw: value.raw, factor: value.factor, model: value.modelVersion, calibration: value.calibration }} />
      {value.valid < 8 && <span className="badge warning">{value.valid}/8</span>}</div>
    <div className="snapshot-grid">{value.categories.map(c => <div key={c.id}><Message id={`cat.${c.id}`} />
      <b title={String(c.value ?? '—')} className={side(c.value ?? 0)}>{c.value == null ? '—' : c.value > 0 ? '▲' : c.value < 0 ? '▼' : '·'} {ret5 != null && c.value != null && actual(ret5) !== side(c.value) ? '×' : ''}</b></div>)}</div></details>
}

function Record({ me, app, ret, hit }: { me: Direction; app: AppJudgment | null; ret: number | null; hit: boolean | null }) {
  return <Message id="journal.record" vars={{ me: t(`choice.${copyId[me]}`), app: app ? t(`grade.${copyId[app.grade]}`) : '—',
    actual: ret == null ? '—' : signed(ret) + '%', outcome: t(outcomeId(hit, me, ret)) }} />
}

function PastEntry({ entry }: { entry: JournalEntry }) {
  return <article className="past-entry card"><div className="row spread"><Link to={'/ticker/' + entry.symbol}><b>{entry.symbol}</b></Link><time>{entry.targetSession}</time></div>
    <p className="journal-compare"><Message id="journal.one" />: <Record me={entry.direction} app={entry.appJudgment} ret={entry.actualReturn} hit={entry.hit} /></p>
    <p className="journal-compare"><Message id="journal.five" />: <Record me={entry.direction5} app={entry.appJudgment} ret={entry.actualReturn5} hit={entry.hit5} /></p>
    {entry.memo && <details><summary><Message id="journal.memo" /></summary><p className="user-memo small">{entry.memo}</p></details>}
    {entry.appJudgment ? <Snapshot value={entry.appJudgment} ret5={entry.actualReturn5} /> : <p className="small"><Message id="journal.appPending" /></p>}
  </article>
}

// 비회원 샘플: 앱 등급과 실제 등락은 /api/dashboard 결과 첫 줄, '나'만 예시
function GuestSample() {
  const [row, setRow] = useState<{ date: string; grade: string; ret: number } | null>(null)
  useEffect(() => {
    oa.dashboard().then(d => { const r = d.results[0]; if (r) setRow({ date: r.targetSession, grade: t(`grade.${copyId[r.grade]}`), ret: r.actualReturn }) }).catch(() => setRow(null))
  }, [])
  if (!row) return null
  return <div className="sample-record">SPY {md(row.date)} · <Message id="journal.record" vars={{ me: t(row.ret >= 0 ? 'choice.up' : 'choice.down'), app: row.grade, actual: signed(row.ret) + '%', outcome: t('outcome.hit') }} /></div>
}

export function Journal() {
  const [params] = useSearchParams()
  const [symbol, setSymbol] = useState((params.get('symbol') ?? 'SPY').toUpperCase())
  const [list, setList] = useState<JournalEntry[]>([])
  const [info, setInfo] = useState<{ target: string | null; closed: string | null } | null>(null)
  const [draft, setDraft] = useState<{ one: Direction | null; five: Direction | null; memo: string } | null>(null)
  const [saved, setSaved] = useState(false), [error, setError] = useState<string | null>(null), [invalid, setInvalid] = useState(false), [busy, setBusy] = useState(false)
  const [, redraw] = useState(0)
  const guest = !tokens.access()

  useEffect(() => {
    if (guest) return
    oa.journals().then(d => { setInfo({ target: d.targetSession, closed: d.closedSession }); setList(d.entries) }).catch(e => setError((e as Error).message))
  }, [guest])

  const target = info?.target
  const open = target ? marketOpenKst(target) : null
  const locked = open ? Date.now() >= open.at.getTime() : false
  // 화면을 열어 둔 채 마감 시각이 지나면 잠근다
  const openAt = open?.at.getTime()
  useEffect(() => {
    if (!openAt || Date.now() >= openAt) return
    const timer = setTimeout(() => redraw(n => n + 1), openAt - Date.now() + 500)
    return () => clearTimeout(timer)
  }, [openAt])

  const today = list.filter(e => e.targetSession === target), past = list.filter(e => e.targetSession !== target)
  const existing = today.find(e => e.symbol === symbol)
  const one = draft?.one ?? existing?.direction ?? null, five = draft?.five ?? existing?.direction5 ?? null, memo = draft?.memo ?? existing?.memo ?? ''
  const closed = locked ? target : info?.closed

  const scoredPast = past.filter(e => e.appJudgment)
  const ids = [...new Set(scoredPast.flatMap(e => e.appJudgment!.categories.map(c => c.id)))]
  const similarities = ids.map(id => {
    const valueOf = (e: JournalEntry) => e.appJudgment!.categories.find(c => c.id === id)!.value
    const comparable = scoredPast.filter(e => e.direction5 !== 'HOLD' && valueOf(e) != null)
    const matches = comparable.filter(e => e.direction5.toLowerCase() === side(valueOf(e)!)).length
    const scored = comparable.filter(e => e.actualReturn5 != null)
    const peerHits = scored.filter(e => actual(e.actualReturn5!) === side(valueOf(e)!)).length
    return { id, total: comparable.length, rate: comparable.length ? matches / comparable.length * 100 : 0,
      peerRate: scored.length ? peerHits / scored.length * 100 : 0, myRate: scored.length ? scored.filter(e => e.hit5).length / scored.length * 100 : 0 }
  }).sort((a, b) => b.rate - a.rate)
  const similar = similarities[0]

  function select(value: string) { setSymbol(value.toUpperCase()); setDraft(null); setSaved(false); setInvalid(false); setError(null) }
  function update(change: Partial<NonNullable<typeof draft>>) { setDraft({ one, five, memo, ...change }); setSaved(false) }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!target || one == null || five == null || locked) return
    setBusy(true); setError(null); setInvalid(false)
    try {
      const entry = await oa.saveJournal({ symbol: symbol.trim().toUpperCase(), targetSession: target, direction: one, direction5: five, memo: memo || null })
      setList(l => [entry, ...l.filter(e => !(e.symbol === entry.symbol && e.targetSession === entry.targetSession))])
      setDraft(null); setSaved(true)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'M003') setInvalid(true)
      else setError((e as Error).message)
    } finally { setBusy(false) }
  }

  const links = <div className="inline-actions"><Link className="action-link" to={'/ticker/' + (symbol || 'SPY')}><Message id="action.ticker" vars={{ symbol: symbol || 'SPY' }} /></Link><Link to="/hit-rates"><Message id="action.verify" /></Link></div>
  return <div className="screen journal-page"><title>OA · 판단 기록</title><div className="row spread"><h1><Message id="page.journal" /></h1></div>
    {guest ? <section className="card"><p><Message id="journal.guest" /></p><GuestSample />
      <Link className="btn" to={'/login?next=' + encodeURIComponent('/journal?symbol=' + symbol)}><Message id="action.journal.login" /></Link><Link to="/hit-rates"><Message id="action.verify" /></Link></section> : <>
      {/* 화면을 열어 둔 채 마감되면 다음 거래일 칸은 다시 불러와야 생기니 아래에서 쓰라고 하지 않는다 */}
      {closed && <section className="card"><Message id={locked ? 'journal.locked' : 'journal.closed'} vars={{ date: closed }} /></section>}
      {error && !info && <p className="err" role="alert"><Message id="load.error" vars={{ message: error }} /></p>}
      <div className="journal-columns"><div className="screen"><form className="card" onSubmit={submit}>
        <Heading title={<>{target} <Message id="journal.entry" /></>} tip="journal" vars={{ close: open?.label ?? '—', limit: MEMO_LIMIT }} level={2} />
        <label className="field"><Message id="journal.symbol" /><input className="input" value={symbol} autoComplete="off" maxLength={16} disabled={locked} aria-invalid={invalid} aria-describedby={invalid ? 'symbol-error' : undefined} onChange={event => select(event.target.value)} /></label>
        {invalid && <p className="err" id="symbol-error" role="alert"><Message id="journal.symbol.invalid" /></p>}
        <div className="chips">{QUICK.map(value => <button type="button" key={value} aria-pressed={symbol === value} onClick={() => select(value)}>{value}</button>)}</div>
        {(['one', 'five'] as const).map(horizon => <fieldset key={horizon} disabled={locked}><legend><Message id={horizon === 'one' ? 'journal.one' : 'journal.five'} /></legend><div className="direction-choices">{DIRECTIONS.map(value =>
          <button key={value} type="button" className={copyId[value]} aria-pressed={(horizon === 'one' ? one : five) === value} onClick={() => update({ [horizon]: value })}><Choice value={value} /></button>)}</div></fieldset>)}
        <label className="field"><Message id="journal.memo" /><textarea className="input" rows={2} maxLength={MEMO_LIMIT} disabled={locked} value={memo} onChange={event => update({ memo: event.target.value })} /></label>
        {error && info && <p className="err" role="alert">{error}</p>}
        <button className="btn" type="submit" disabled={locked || busy || !target || one == null || five == null || !symbol.trim()}><Message id="action.save" /></button>{saved && <p role="status"><Message id="journal.saved" /></p>}
      </form>{today.map(entry => <section className="card" key={entry.symbol}><div className="row spread"><b>{entry.symbol}</b><Message id="journal.saved" /></div>
        {entry.appJudgment ? <Snapshot value={entry.appJudgment} /> : <p className="small"><Message id="journal.appPending" /></p>}
        {!locked && <button type="button" className="plain-action" onClick={() => { select(entry.symbol); document.querySelector<HTMLInputElement>('.journal-page input')?.focus() }}><Message id="action.journal.edit" /></button>}</section>)}</div>
      <section className="journal-history"><Heading title={<Message id="journal.past" />} tip="past" />
        {past.length === 0 ? <p className="empty"><Message id="journal.empty" /></p> : <>
          {similar && <div className="affinity card"><Message id="journal.affinityShort" vars={{ category: t(`cat.${similar.id}`), rate: similar.rate.toFixed(0) }} /><Tip topic="affinity" vars={{ total: similar.total, peerRate: similar.peerRate.toFixed(0), myRate: similar.myRate.toFixed(0) }} /></div>}
          {past.map(entry => <PastEntry entry={entry} key={entry.targetSession + entry.symbol} />)}
        </>}
      </section></div>
    </>}{links}
  </div>
}
