import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api, oa, tokens } from '../api'
import { t } from '../copy'
import { nameOf } from '../ta/labels'
import { Message } from './Content'

// 헤더 검색창에 치면 그 자리에서 결과가 펼쳐진다
function Search() {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [results, setResults] = useState<{ symbol: string; name: string | null }[]>([])
  const [loaded, setLoaded] = useState('')
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const key = query.trim().toUpperCase()

  useEffect(() => {
    if (!key) return
    // 늦게 온 이전 검색어 응답이 새 결과를 덮지 않게 한다
    let alive = true
    const timer = setTimeout(() => {
      oa.tickers(key)
        .then((r) => { if (alive) { setResults(r); setLoaded(key) } })
        .catch(() => { if (alive) { setResults([]); setLoaded(key) } })
    }, 200)
    return () => { alive = false; clearTimeout(timer) }
  }, [key])

  const show = !!key && open && loaded === key
  const first = results[0]

  return <form className="search" role="search" onSubmit={(event) => {
    event.preventDefault()
    if (first && show) {
      setOpen(false)
      setQuery('')
      navigate('/ticker/' + first.symbol)
    }
  }} onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }} onKeyDown={(event) => {
    if (event.key === 'Escape') {
      input.current?.focus()
      setOpen(false)
    }
  }}>
    <div className="search-box">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" />
      </svg>
      <input ref={input} type="search" aria-label={t('search.label')} placeholder={t('search.label')}
        autoComplete="off" autoCapitalize="characters" value={query} onFocus={() => setOpen(true)}
        onChange={(event) => { setQuery(event.target.value); setOpen(true) }} />
    </div>
    {show && <div className="search-results" aria-label="검색 결과">
      {results.map((item) => <Link key={item.symbol} className="search-item" to={'/ticker/' + item.symbol}
        onClick={() => { setQuery(''); setOpen(false) }}>
        <span className="row"><b>{item.symbol}</b>{nameOf(item) && <span className="muted">{nameOf(item)}</span>}</span>
        <span aria-hidden="true" className="chevron">›</span>
      </Link>)}
      {!results.length && <p role="status" className="search-empty">
        <Message id="search.empty" vars={{ query: query.trim() }} />
      </p>}
    </div>}
  </form>
}

// 계정 메뉴를 열 때마다 확인 체크와 오류를 새로 시작하도록 메뉴 안에서만 산다
function Withdraw({ onDone }: { onDone: () => void }) {
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return <details>
    <summary><Message id="account.withdraw" /></summary>
    <div className="field">
      <p className="sub"><Message id="account.withdraw.notice" /></p>
      <label className="row" style={{ minHeight: 44 }}>
        <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
        <Message id="account.withdraw.confirm" />
      </label>
      <button type="button" className="btn" disabled={!agreed} style={agreed ? { background: 'var(--red)' } : undefined}
        onClick={() => api.withdraw().then(onDone, (e: Error) => setError(e.message))}><Message id="action.withdraw" /></button>
      {error && <p className="err" role="alert">{error}</p>}
    </div>
  </details>
}

function Account() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const email = tokens.email()
  // 로그인이 필요한 화면(판단 기록)에 남지 않게 오늘 시장으로 보낸다
  const leave = () => { tokens.clear(); setOpen(false); navigate('/') }
  const outer = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const firstItem = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    firstItem.current?.focus()
    function outside(event: PointerEvent) {
      if (!outer.current?.contains(event.target as Node)) setOpen(false)
    }
    function keyboard(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', keyboard)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', keyboard)
    }
  }, [open])

  return <div className="account" ref={outer}>
    <button ref={trigger} type="button" className="icon-btn" aria-label={t('account.label')} aria-expanded={open} aria-controls="account-panel"
      onClick={() => setOpen(!open)}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
      </svg>
    </button>
    {open && <>
      <div className="account-backdrop" aria-hidden="true" onClick={() => { setOpen(false); trigger.current?.focus() }} />
      <section className="account-panel card" id="account-panel" aria-label={t('account.label')}>
        <h2><Message id="account.label" /></h2>
        {tokens.access()
          ? <>
            {email && <p className="sub">{email}</p>}
            {/* 서버 로그아웃이 실패해도 이 기기에서는 로그아웃한다 */}
            <button ref={firstItem} type="button" className="btn btn-weak" onClick={() => { api.logout().catch(() => {}).finally(leave) }}>
              <Message id="action.logout" />
            </button>
            <Withdraw onDone={leave} />
          </>
          : <Link className="btn btn-weak" to="/login" onClick={() => setOpen(false)}><Message id="action.login" /></Link>}
        <button type="button" className="plain-action" onClick={() => { setOpen(false); trigger.current?.focus() }}><Message id="action.close" /></button>
      </section>
    </>}
  </div>
}

export function Layout() {
  const { pathname } = useLocation()
  return <div className="page">
    <div className="wrap">
      <div className="site-head">
        <header className="header">
          <Link to="/" className="logo">OA<span className="logo-sub"><Message id="brand.sub" /></span></Link>
          <Search key={'search' + pathname} />
          <Account key={'account' + pathname} />
        </header>
        <nav className="nav" aria-label="주 메뉴">
          <NavLink to="/" end><Message id="nav.dashboard" /></NavLink>
          <NavLink to="/hit-rates"><Message id="nav.verify" /></NavLink>
          <NavLink to="/journal"><Message id="nav.journal" /></NavLink>
        </nav>
      </div>
      <main><Outlet /></main>
    </div>
  </div>
}
