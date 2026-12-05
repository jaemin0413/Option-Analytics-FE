import { useLayoutEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Message } from './components/Content'
import { Auth } from './pages/Auth'
import { Dashboard } from './pages/Dashboard'
import { HitRate } from './pages/HitRate'
import { Journal } from './pages/Journal'
import { Ticker } from './pages/Ticker'

function ScrollToPage() {
  const { pathname } = useLocation()
  useLayoutEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

function SignupAlias() {
  const { search } = useLocation()
  return <Navigate replace to={'/sign-up' + search} />
}

function UnknownRoute() {
  return <section className="card">
    <title>404 · OA</title>
    <h1>404</h1>
    <p><Message id="route.missing" /></p>
    <Link className="action-link" to="/"><Message id="action.dashboard" /></Link>
  </section>
}

// 종목을 바꾸면 화면 상태를 새로 시작한다
function TickerRoute() {
  const { symbol = '' } = useParams()
  return <Ticker key={symbol} />
}

// 로그인이 필요한 건 판단 기록뿐이다. 비회원이면 페이지가 샘플과 로그인 버튼을 보여 준다
function JournalRoute() {
  const [params] = useSearchParams()
  return <Journal key={params.get('symbol') ?? ''} />
}

export default function App() {
  return <>
    <ScrollToPage />
    <Routes>
      {/* 같은 컴포넌트라 key가 없으면 로그인↔가입을 오갈 때 입력값이 남는다 */}
      <Route path="/login" element={<Auth key="login" />} />
      <Route path="/sign-up" element={<Auth key="sign-up" signup />} />
      <Route path="/signup" element={<SignupAlias />} />
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="/ticker/:symbol" element={<TickerRoute />} />
        <Route path="/hit-rates" element={<HitRate />} />
        <Route path="/journal" element={<JournalRoute />} />
        <Route path="*" element={<UnknownRoute />} />
      </Route>
    </Routes>
  </>
}
