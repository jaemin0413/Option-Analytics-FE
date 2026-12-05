import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api, oa, tokens } from '../api'
import { Message } from '../components/Content'

const kstTime = (iso: string) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))

export function Auth({ signup = false }: { signup?: boolean }) {
  const [params] = useSearchParams()
  const joined = (useLocation().state as { joined?: string } | null)?.joined
  const navigate = useNavigate()
  // 주소창에서 온 값이라 로그인이 필요한 판단 기록 경로만 받는다
  const next = params.get('next')
  const destination = next === '/journal' || next?.startsWith('/journal?') ? next : '/'
  const authLink = (path: string) => path + (destination === '/' ? '' : '?next=' + encodeURIComponent(destination))
  const [email, setEmail] = useState(joined ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // 발표 시각은 응답에서 읽는다. 못 받으면 그 줄만 뺀다
  const [publishAt, setPublishAt] = useState<string | null>(null)
  useEffect(() => { oa.dashboard().then(d => setPublishAt(d.publication.nextPublishAt), () => {}) }, [])

  if (tokens.access()) return <Navigate to={destination} replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (signup) {
        await api.signUp(email, password)
        navigate(authLink('/login'), { state: { joined: email } })
      } else {
        await api.login(email, password)
        navigate(destination, { replace: true })
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const id = signup ? 'signup' : 'login'
  return <main className="auth">
    <title>{(signup ? '회원가입' : '로그인') + ' · OA'}</title>
    <div className="auth-inner">
      <div className="intro">
        <h1>OA</h1>
        <p><Message id="auth.overview" /></p>
        {publishAt && <p className="sub"><Message id="auth.schedule" vars={{ time: kstTime(publishAt) }} /></p>}
      </div>
      <form className="card auth-actions" aria-labelledby={id + '-title'} onSubmit={submit}>
        <h2 id={id + '-title'}><Message id={signup ? 'action.signup' : 'action.login'} /></h2>
        {joined && !signup && <p role="status" className="muted">가입했습니다. 로그인해 주세요.</p>}
        <div className="field">
          <label htmlFor={id + '-email'}>이메일</label>
          <input id={id + '-email'} className="input" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={255}
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={id + '-password'}>비밀번호</label>
          {/* 길이 제한은 가입에만 둔다. 로그인은 서버가 판정한다 */}
          <input id={id + '-password'} className="input" type="password" autoComplete={signup ? 'new-password' : 'current-password'} required
            aria-describedby={signup ? 'signup-password-hint' : undefined} minLength={signup ? 8 : undefined} maxLength={signup ? 64 : undefined}
            value={password} onChange={(e) => setPassword(e.target.value)} />
          {signup && <span id="signup-password-hint" className="small">8자 이상 64자 이하</span>}
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        <button type="submit" className="btn" disabled={busy}><Message id={signup ? 'action.signup' : 'action.login'} /></button>
        <Link className="btn btn-weak" to="/"><Message id="action.explore" /></Link>
      </form>
      <Link className="action-link" to={authLink(signup ? '/login' : '/sign-up')}>
        <Message id={signup ? 'action.login' : 'action.signup'} />
      </Link>
    </div>
  </main>
}
